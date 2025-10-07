import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Paper,
  Divider,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { useQuiz } from '../context/QuizContext';
import LoadingSpinner from '../components/common/LoadingSpinner';

const QuizPrintQuestionsPage = () => {
  const { quizId, sessionId } = useParams();
  const { user } = useAuth();

  const [quiz, setQuiz] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadQuizAndSubmission();
  }, [quizId, sessionId]);

  useEffect(() => {
    // Trigger print dialog when quiz and submission are loaded
    if (quiz && submission && !loading) {
      // Small delay to ensure DOM is rendered
      setTimeout(() => {
        window.print();
      }, 500);
    }
  }, [quiz, submission, loading]);

  const loadQuizAndSubmission = async () => {
    try {
      setLoading(true);
      // Load submission data directly using the submission ID (which is passed as sessionId)
      const token = localStorage.getItem('token');
      const submissionResponse = await fetch(`/api/submissions/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!submissionResponse.ok) {
        throw new Error('Failed to load submission data');
      }

      const submissionData = await submissionResponse.json();
      setQuiz(submissionData.quiz);
      setSubmission(submissionData);
    } catch (error) {
      console.error('Error loading quiz and submission:', error);
      setError('Failed to load quiz questions and answers');
    } finally {
      setLoading(false);
    }
  };

  // Helper function to get student's answer for a question
  const getStudentAnswer = (questionId) => {
    if (!submission || !submission.answers) return null;
    const answer = submission.answers.find(a => a.questionId === questionId);
    return answer ? answer.answer : null;
  };

  // Helper function to check if answer is correct
  const isAnswerCorrect = (questionId) => {
    if (!submission || !submission.answers) return null;
    const answer = submission.answers.find(a => a.questionId === questionId);
    return answer ? answer.isCorrect : null;
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error || !quiz) {
    return (
      <Container maxWidth="md" sx={{ mt: 4 }}>
        <Typography variant="h6" color="error">
          {error || 'Quiz not found'}
        </Typography>
      </Container>
    );
  }

  return (
    <Container maxWidth="md" sx={{ mt: 2, mb: 2 }}>
      {/* Print-specific styles */}
      <style>
        {`
          @media print {
            body { margin: 0; }
            .no-print { display: none !important; }
            .print-break { page-break-after: always; }
          }
        `}
      </style>

      <Paper sx={{ p: 3 }}>
        {/* Header */}
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Typography variant="h4" gutterBottom>
            {quiz.title}
          </Typography>
          {quiz.description && (
            <Typography variant="body1" color="text.secondary">
              {quiz.description}
            </Typography>
          )}
        </Box>

        {/* Quiz Info */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Category:</strong> {quiz.category || 'Not specified'}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Difficulty:</strong> {quiz.difficulty || 'Not specified'}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Total Questions:</strong> {quiz.questions?.length || 0}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Time Limit:</strong> {quiz.settings?.timeLimit || 60} minutes
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Passing Score:</strong> {quiz.settings?.passingScore || 60}%
          </Typography>
        </Box>

        {/* Instructions */}
        {quiz.instructions && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" gutterBottom>
              Instructions
            </Typography>
            <Typography variant="body2">
              {quiz.instructions}
            </Typography>
          </Box>
        )}

        <Divider sx={{ my: 3 }} />

        {/* Questions */}
        <Typography variant="h5" gutterBottom>
          Questions
        </Typography>

        <List>
          {quiz.questions?.map((question, index) => (
            <ListItem key={question._id} sx={{ flexDirection: 'column', alignItems: 'flex-start', py: 2 }}>
              <ListItemText
                primary={
                  <Typography variant="h6" sx={{ mb: 1 }}>
                    Question {index + 1}
                  </Typography>
                }
                secondary={
                  <Box>
                    <Typography variant="body1" sx={{ mb: 2 }}>
                      {question.question}
                    </Typography>

                    {/* Question type and points */}
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                      Type: {question.type} | Points: {question.points || 1}
                    </Typography>

                    {/* Options for multiple choice */}
                    {question.options && question.options.length > 0 && (
                      <Box sx={{ mb: 2 }}>
                        {question.options.map((option, optIndex) => (
                          <Typography key={optIndex} variant="body2" sx={{ mb: 0.5 }}>
                            {String.fromCharCode(65 + optIndex)}. {option.text}
                          </Typography>
                        ))}
                      </Box>
                    )}

                    {/* Student Answer */}
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="body2" sx={{ mb: 1, fontWeight: 'bold' }}>
                        Your Answer:
                      </Typography>
                      <Box sx={{ p: 1, border: '1px solid #ccc', borderRadius: 1, minHeight: 40, bgcolor: '#f9f9f9' }}>
                        {(() => {
                          const studentAnswer = getStudentAnswer(question._id);
                          const isCorrect = isAnswerCorrect(question._id);

                          if (studentAnswer) {
                            return (
                              <Typography variant="body2" sx={{
                                color: isCorrect === true ? 'success.main' :
                                       isCorrect === false ? 'error.main' : 'text.primary',
                                fontWeight: 'medium'
                              }}>
                                {question.type === 'multiple-choice' && question.options ?
                                  question.options.find(opt => opt._id === studentAnswer)?.text || studentAnswer :
                                  studentAnswer
                                }
                                {isCorrect === true && ' ✓'}
                                {isCorrect === false && ' ✗'}
                              </Typography>
                            );
                          } else {
                            return (
                              <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                                No answer provided
                              </Typography>
                            );
                          }
                        })()}
                      </Box>

                      {/* Show correct answer if available and student got it wrong */}
                      {(() => {
                        const studentAnswer = getStudentAnswer(question._id);
                        const isCorrect = isAnswerCorrect(question._id);

                        if (isCorrect === false && question.correctAnswer) {
                          return (
                            <Box sx={{ mt: 1 }}>
                              <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 'bold', color: 'success.main' }}>
                                Correct Answer:
                              </Typography>
                              <Box sx={{ p: 1, border: '1px solid #4caf50', borderRadius: 1, bgcolor: '#e8f5e8' }}>
                                <Typography variant="body2" color="success.main">
                                  {question.type === 'multiple-choice' && question.options ?
                                    question.options.find(opt => opt._id === question.correctAnswer)?.text || question.correctAnswer :
                                    question.correctAnswer
                                  }
                                </Typography>
                              </Box>
                            </Box>
                          );
                        }
                        return null;
                      })()}
                    </Box>
                  </Box>
                }
              />

              {/* Page break after each question for better printing */}
              {index < quiz.questions.length - 1 && (
                <Box sx={{ width: '100%', mt: 2 }} className="print-break" />
              )}
            </ListItem>
          ))}
        </List>

        {/* Footer */}
        <Box sx={{ mt: 4, pt: 2, borderTop: '1px solid #ccc', textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Generated by QuizKnow on {new Date().toLocaleString()}
          </Typography>
        </Box>
      </Paper>
    </Container>
  );
};

export default QuizPrintQuestionsPage;
