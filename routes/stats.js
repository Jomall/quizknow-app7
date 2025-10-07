const express = require('express');
const User = require('../models/User');
const Quiz = require('../models/Quiz');
const QuizSubmission = require('../models/QuizSubmission');

const router = express.Router();

// Get public stats for homepage
router.get('/', async (req, res) => {
  try {
    // Active Users: count users who are not suspended
    const activeUsers = await User.countDocuments({ isSuspended: { $ne: true } });

    // Quizzes Created: total quizzes
    const quizzesCreated = await Quiz.countDocuments();

    // Questions Answered: sum of all answers across submissions
    const submissions = await QuizSubmission.find().select('answers');
    const questionsAnswered = submissions.reduce((total, sub) => total + sub.answers.length, 0);

    res.json({
      activeUsers,
      quizzesCreated,
      questionsAnswered
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
});

module.exports = router;
