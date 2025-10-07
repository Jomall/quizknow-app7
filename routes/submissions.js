const express = require('express');
const QuizSubmission = require('../models/QuizSubmission');
const Quiz = require('../models/Quiz');
const PDFDocument = require('pdfkit');
const { auth, checkApproved } = require('../middleware/auth');

const router = express.Router();

// Submit quiz (student only)
router.post('/', auth, checkApproved, async (req, res) => {
  try {
    const { quizId, answers } = req.body;

    // Check if quiz exists
    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    // Check if student is assigned to this quiz
    const isAssigned = quiz.students.some(s =>
      s.student.toString() === req.user.id && !s.submittedAt
    );

    if (!isAssigned) {
      return res.status(403).json({ message: 'Not assigned to this quiz' });
    }

    // Calculate score
    let score = 0;
    const totalQuestions = quiz.questions.length;

    const submissionAnswers = answers.map(answer => {
      const question = quiz.questions.find(q => q._id.toString() === answer.questionId);
      const isCorrect = question && question.correctAnswer === answer.answer;

      if (isCorrect) score++;

      return {
        questionId: answer.questionId,
        answer: answer.answer,
        isCorrect
      };
    });

    const percentage = (score / totalQuestions) * 100;

    // Create submission
    const submission = new QuizSubmission({
      quiz: quizId,
      student: req.user.id,
      answers: submissionAnswers,
      score,
      percentage,
      maxScore: quiz.questions.reduce((total, q) => total + (q.points || 1), 0),
      totalQuestions
    });

    await submission.save();

    // Update quiz student record
    const studentIndex = quiz.students.findIndex(s =>
      s.student.toString() === req.user.id
    );
    quiz.students[studentIndex].submittedAt = new Date();
    await quiz.save();

    // Auto-complete if manual review not required
    if (!quiz.settings.requireManualReview) {
      submission.isCompleted = true;
      submission.reviewedAt = new Date();
      await submission.save();
    }

    res.status(201).json({
      message: 'Quiz submitted successfully',
      submission: {
        id: submission._id,
        score,
        percentage,
        totalQuestions
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get my submissions (student only)
router.get('/my-submissions', auth, async (req, res) => {
  try {
    const submissions = await QuizSubmission.find({ student: req.user.id })
      .populate('quiz')
      .sort({ submittedAt: -1 });

    res.json(submissions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get submissions for a quiz (instructor only)
router.get('/quiz/:quizId', auth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.quizId);

    if (!quiz) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    if (quiz.instructor.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const submissions = await QuizSubmission.find({ quiz: req.params.quizId })
      .populate('student', 'username profile.firstName profile.lastName')
      .sort({ submittedAt: -1 });

    res.json(submissions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get submission by ID
router.get('/:id', auth, async (req, res) => {
  try {
    const submission = await QuizSubmission.findById(req.params.id)
      .populate('quiz')
      .populate('student', 'username profile.firstName profile.lastName');

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    // Check if user has access
    const isStudent = submission.student._id.toString() === req.user.id;
    const isInstructor = submission.quiz.instructor.toString() === req.user.id;

    if (!isStudent && !isInstructor) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(submission);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Mark submission as reviewed (instructor only)
router.put('/:id/review', auth, async (req, res) => {
  try {
    const submission = await QuizSubmission.findById(req.params.id)
      .populate('quiz');

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    if (submission.quiz.instructor.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    submission.reviewedAt = new Date();
    submission.isCompleted = true;
    await submission.save();

    res.json({ message: 'Submission marked as reviewed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Delete single submission (instructor only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const submission = await QuizSubmission.findById(req.params.id)
      .populate('quiz');

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    if (submission.quiz.instructor.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Update quiz student record to allow retake
    const studentIndex = submission.quiz.students.findIndex(s =>
      s.student.toString() === submission.student.toString()
    );
    if (studentIndex >= 0) {
      submission.quiz.students[studentIndex].submittedAt = undefined;
      await submission.quiz.save();
    }

    await QuizSubmission.findByIdAndDelete(req.params.id);

    res.json({ message: 'Submission cleared successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Delete multiple submissions (batch clear) (instructor only)
router.delete('/', auth, async (req, res) => {
  try {
    const { submissionIds } = req.body;

    if (!submissionIds || !Array.isArray(submissionIds) || submissionIds.length === 0) {
      return res.status(400).json({ message: 'submissionIds array is required' });
    }

    // Get all submissions to verify ownership
    const submissions = await QuizSubmission.find({ _id: { $in: submissionIds } })
      .populate('quiz');

    if (submissions.length !== submissionIds.length) {
      return res.status(404).json({ message: 'One or more submissions not found' });
    }

    // Verify all submissions belong to the same instructor
    const instructorId = submissions[0].quiz.instructor.toString();
    const allSameInstructor = submissions.every(sub =>
      sub.quiz.instructor.toString() === instructorId
    );

    if (!allSameInstructor || instructorId !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Update quiz student records to allow retakes
    const quizUpdates = {};
    submissions.forEach(submission => {
      const quizId = submission.quiz._id.toString();
      if (!quizUpdates[quizId]) {
        quizUpdates[quizId] = [];
      }
      quizUpdates[quizId].push(submission.student.toString());
    });

    for (const [quizId, studentIds] of Object.entries(quizUpdates)) {
      const quiz = await Quiz.findById(quizId);
      studentIds.forEach(studentId => {
        const studentIndex = quiz.students.findIndex(s =>
          s.student.toString() === studentId
        );
        if (studentIndex >= 0) {
          quiz.students[studentIndex].submittedAt = undefined;
        }
      });
      await quiz.save();
    }

    // Delete submissions
    const result = await QuizSubmission.deleteMany({ _id: { $in: submissionIds } });

    res.json({
      message: `${result.deletedCount} submissions cleared successfully`
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Download quiz results PDF (student only)
router.get('/:id/pdf', auth, async (req, res) => {
  try {
    const submission = await QuizSubmission.findById(req.params.id)
      .populate('quiz')
      .populate('student', 'username profile.firstName profile.lastName');

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    // Check if user has access (student can only download their own results)
    if (submission.student._id.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Create PDF document
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50
    });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="quiz-results-${submission.quiz.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf"`);

    // Pipe PDF to response
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('Quiz Results', { align: 'center' });
    doc.moveDown();

    // Student info
    doc.fontSize(14).text(`Student: ${submission.student.profile?.firstName || ''} ${submission.student.profile?.lastName || ''}`.trim() || submission.student.username);
    doc.text(`Quiz: ${submission.quiz.title}`);
    doc.text(`Submitted: ${new Date(submission.submittedAt).toLocaleString()}`);
    doc.moveDown();

    // Score summary
    doc.fontSize(16).text('Score Summary', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(12);
    doc.text(`Score: ${submission.percentage}%`);
    doc.text(`Correct Answers: ${submission.answers.filter(a => a.isCorrect).length} out of ${submission.quiz.questions.length}`);
    doc.text(`Time Spent: ${Math.floor(submission.timeSpent / 60)}h ${submission.timeSpent % 60}m`);
    doc.moveDown();

    // Question breakdown
    doc.fontSize(16).text('Question Breakdown', { underline: true });
    doc.moveDown(0.5);

    submission.quiz.questions.forEach((question, index) => {
      const answer = submission.answers.find(a => a.questionId === question._id.toString());

      doc.fontSize(12).text(`${index + 1}. ${question.question.substring(0, 80)}${question.question.length > 80 ? '...' : ''}`);
      doc.fontSize(10);

      if (question.type === 'multiple-choice') {
        doc.text(`Your answer: ${answer?.answer || 'Not answered'}`);
        doc.text(`Correct answer: ${question.correctAnswer}`);
      } else {
        doc.text(`Your answer: ${answer?.answer || 'Not answered'}`);
      }

      doc.text(`Result: ${answer?.isCorrect ? 'Correct' : 'Incorrect'}`);
      doc.moveDown(0.5);

      // Check if we need a new page
      if (doc.y > 700) {
        doc.addPage();
      }
    });

    // Footer
    doc.fontSize(10).text(`Generated on ${new Date().toLocaleString()}`, { align: 'center' });

    // Finalize PDF
    doc.end();

  } catch (error) {
    console.error('Error generating PDF:', error);
    res.status(500).json({ message: 'Failed to generate PDF' });
  }
});

module.exports = router;
