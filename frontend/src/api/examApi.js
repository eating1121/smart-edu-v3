import client from './client';

const examApi = {
  // ===== Exam CRUD =====

  /**
   * GET /api/v1/exams
   */
  getExams(params = {}) {
    return client.get('/exams', { params });
  },

  /**
   * GET /api/v1/exams/{examId}
   */
  getExam(examId) {
    return client.get(`/exams/${examId}`);
  },

  /**
   * POST /api/v1/exams
   */
  createExam(data) {
    return client.post('/exams', data);
  },

  /**
   * PUT /api/v1/exams/{examId}
   */
  updateExam(examId, data) {
    return client.put(`/exams/${examId}`, data);
  },

  /**
   * DELETE /api/v1/exams/{examId}
   */
  deleteExam(examId) {
    return client.delete(`/exams/${examId}`);
  },

  // ===== Exam participation =====

  /**
   * GET /api/v1/exams/{examId}/paper
   * Student: get the exam paper for taking
   */
  getExamPaper(examId) {
    return client.get(`/exams/${examId}/paper`);
  },

  /**
   * POST /api/v1/exams/{examId}/submit
   * Submit exam answers
   */
  submitExam(examId, answers) {
    return client.post(`/exams/${examId}/submit`, { answers });
  },

  /**
   * POST /api/v1/exams/{examId}/save
   * Auto-save progress
   */
  saveExamProgress(examId, answers) {
    return client.post(`/exams/${examId}/save`, { answers });
  },

  // ===== Grading =====

  /**
   * GET /api/v1/exams/{examId}/submissions
   */
  getSubmissions(examId, params = {}) {
    return client.get(`/exams/${examId}/submissions`, { params });
  },

  /**
   * GET /api/v1/exams/{examId}/submissions/{studentId}
   */
  getSubmissionDetail(examId, studentId) {
    return client.get(`/exams/${examId}/submissions/${studentId}`);
  },

  /**
   * POST /api/v1/exams/{examId}/grade/{studentId}
   * Grade a submission
   */
  gradeSubmission(examId, studentId, grades) {
    return client.post(`/exams/${examId}/grade/${studentId}`, { grades });
  },

  /**
   * POST /api/v1/exams/{examId}/ai-grade
   * Trigger AI grading for all ungraded submissions
   */
  triggerAIGrading(examId) {
    return client.post(`/exams/${examId}/ai-grade`);
  },

  // ===== Exam analytics =====

  /**
   * GET /api/v1/exams/{examId}/analysis
   */
  getExamAnalysis(examId, params = {}) {
    return client.get(`/exams/${examId}/analysis`, { params });
  },

  /**
   * GET /api/v1/courses/{courseId}/exam-analysis
   * Get course-level exam analysis
   */
  getCourseExamAnalysis(courseId) {
    return client.get(`/courses/${courseId}/exam-analysis`);
  },

  // ===== Student grades =====

  /**
   * GET /api/v1/students/{studentId}/grades
   */
  getStudentGrades(studentId, params = {}) {
    return client.get(`/students/${studentId}/grades`, { params });
  },

  /**
   * GET /api/v1/students/{studentId}/grades/{examId}
   */
  getStudentGradeDetail(studentId, examId) {
    return client.get(`/students/${studentId}/grades/${examId}`);
  },

  // ===== Publish =====

  /**
   * POST /api/v1/exams/{examId}/publish
   */
  publishExam(examId) {
    return client.post(`/exams/${examId}/publish`);
  },

  // ===== Wrong questions =====

  /**
   * GET /api/v1/students/{studentId}/wrong-questions
   */
  getWrongQuestions(studentId, params = {}) {
    return client.get(`/students/${studentId}/wrong-questions`, { params });
  },

  /**
   * POST /api/v1/students/{studentId}/wrong-questions/{questionId}/retry
   */
  retryWrongQuestion(studentId, questionId) {
    return client.post(`/students/${studentId}/wrong-questions/${questionId}/retry`);
  },
};

export default examApi;
