# Fix Print Questions Button and Add Completed Flag

## Tasks
- [x] Add "Completed" chip to submitted quizzes in StudentDashboardPage.jsx
- [x] Create QuizPrintQuestionsPage.jsx component for displaying quiz questions with student answers in printable format
- [x] Add route for /quiz/:id/print-questions/:sessionId in App.js or router
- [x] Modify print questions button in StudentDashboardPage.jsx to navigate to print page instead of opening PDF
- [x] Ensure print page calls window.print() automatically on load
- [x] Test the print functionality

## Files to modify
- quizknow-app6/client/src/pages/StudentDashboardPage.jsx
- quizknow-app6/client/src/pages/QuizPrintQuestionsPage.jsx (new)
- quizknow-app6/client/src/App.js (add route)
