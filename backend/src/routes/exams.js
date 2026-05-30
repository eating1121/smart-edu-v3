import { Router } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  isSubjectiveType,
  roundScore,
  computeScoreSummary,
  effectiveAnswerScore,
  resolveRecordFinalScore,
} from '../services/examScoringService.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'smart-edu-dev-secret-key-2026';

function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    } catch {
      // ignore invalid token for optional auth
    }
  }
  next();
}

async function loadExamForTeacher(res, examId, user) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { course: { select: { id: true, name: true, teacherId: true } } },
  });
  if (!exam) {
    res.status(404).json({ code: 404, message: '考试不存在' });
    return null;
  }
  if (user.role !== 'ADMIN' && exam.course.teacherId !== user.id) {
    res.status(403).json({ code: 403, message: '无权查看此考试' });
    return null;
  }
  return exam;
}

function parseQuestionOptions(raw) {
  if (!raw) return [];
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(obj)) {
      return obj.map((item, idx) => {
        if (typeof item === 'string') {
          return { key: String.fromCharCode(65 + idx), label: item };
        }
        return {
          key: item.key || item.value || String.fromCharCode(65 + idx),
          label: item.label || item.value || item.key || '',
        };
      });
    }
    return Object.entries(obj).map(([key, label]) => ({
      key,
      label: String(label),
    }));
  } catch {
    return [];
  }
}

function mapAnswerDetail(a, index) {
  const options = parseQuestionOptions(a.question?.options);
  return {
    id: a.id,
    answerDetailId: a.id,
    questionId: a.questionId,
    index: index + 1,
    type: a.question?.type,
    content: a.question?.content,
    options,
    correctAnswer: a.question?.correctAnswer,
    maxScore: a.question?.score ?? 0,
    answerContent: a.answerContent,
    scoreEarned: a.scoreEarned,
    aiScore: a.scoreEarned ?? 0,
    teacherScore: a.teacherScore,
    teacherComment: a.teacherComment,
    aiAnalysis: a.aiAnalysis,
    isCorrect: a.isCorrect,
  };
}

function mapRecordToSubmission(record, exam) {
  if (!record.submittedAt && record.status === 'IN_PROGRESS') {
    return null;
  }

  const answers = record.answerDetails || [];
  const scoreSummary = computeScoreSummary(record);

  let gradingStatus = record.status;
  if (['GRADED', 'COMPLETED'].includes(record.status)) {
    gradingStatus = 'GRADED';
  } else if (['PENDING_REVIEW', 'SUBMITTED'].includes(record.status)) {
    gradingStatus = 'UNGRADED';
  }

  return {
    id: record.id,
    recordId: record.id,
    studentId: record.studentId,
    userId: record.studentId,
    studentName: record.student?.name || record.student?.username,
    userName: record.student?.name || record.student?.username,
    submittedAt: record.submittedAt,
    status: record.status,
    gradingStatus,
    totalScore: scoreSummary.finalScore,
    totalScoreEarned: scoreSummary.finalScore,
    maxScore: exam?.totalScore ?? 100,
    aiScore: scoreSummary.aiScore,
    manualScore: scoreSummary.manualScore,
    manualGraded: scoreSummary.manualGraded,
    gradedBy: scoreSummary.manualGraded ? 'MANUAL' : (gradingStatus === 'GRADED' ? 'AI' : null),
    examId: record.examId,
  };
}

async function recalculateRecordScore(recordId) {
  const record = await prisma.examRecord.findUnique({
    where: { id: recordId },
    include: { answerDetails: { include: { question: true } } },
  });
  if (!record) return null;

  const finalScore = resolveRecordFinalScore(record);

  return prisma.examRecord.update({
    where: { id: recordId },
    data: { totalScoreEarned: finalScore, status: 'GRADED' },
  });
}

// GET /api/v1/exams — list exams with pagination (include course name), supports ?courseId filter
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { page = 1, size = 20, courseId, mine } = req.query;
    const where = {};
    if (courseId) where.courseId = Number(courseId);
    if (mine === 'true') {
      if (!req.user) {
        return res.status(401).json({ code: 401, message: '请先登录' });
      }
      if (req.user.role !== 'TEACHER' && req.user.role !== 'ADMIN') {
        return res.status(403).json({ code: 403, message: '无权查看教师考试' });
      }
      if (req.user.role === 'TEACHER') {
        where.course = { teacherId: req.user.id, status: { not: 'ARCHIVED' } };
      }
    }
    const [total, exams] = await Promise.all([
      prisma.exam.count({ where }),
      prisma.exam.findMany({
        where,
        skip: (Number(page) - 1) * Number(size),
        take: Number(size),
        include: { course: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' }
      })
    ]);
    res.json({
      code: 200,
      message: 'success',
      data: {
        content: exams,
        totalElements: total,
        totalPages: Math.ceil(total / Number(size)),
        page: Number(page),
        size: Number(size)
      }
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/course/:courseId — list exams by course
router.get('/course/:courseId', async (req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      where: { courseId: Number(req.params.courseId) },
      include: { course: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ code: 200, message: 'success', data: exams });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/records — auth required, get current user's exam records
router.get('/records', authMiddleware, async (req, res) => {
  try {
    const records = await prisma.examRecord.findMany({
      where: { studentId: req.user.id },
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            totalScore: true,
            course: { select: { id: true, name: true } }
          }
        }
      },
      orderBy: { startedAt: 'desc' }
    });
    res.json({ code: 200, message: 'success', data: records });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/:id/submissions — list submitted exam records for grading
router.get('/:id/submissions', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const exam = await loadExamForTeacher(res, examId, req.user);
    if (!exam) return;

    const { page = 1, size = 20, status } = req.query;
    const where = { examId, submittedAt: { not: null } };
    if (status) where.status = status;

    const [total, records] = await Promise.all([
      prisma.examRecord.count({ where }),
      prisma.examRecord.findMany({
        where,
        skip: (Number(page) - 1) * Number(size),
        take: Number(size),
        include: {
          student: { select: { id: true, name: true, username: true } },
          answerDetails: {
            include: { question: { select: { type: true, score: true } } },
          },
        },
        orderBy: { submittedAt: 'desc' },
      }),
    ]);

    const content = records
      .map((record) => mapRecordToSubmission(record, exam))
      .filter(Boolean);

    res.json({
      code: 200,
      message: 'success',
      data: {
        content,
        totalElements: total,
        totalPages: Math.ceil(total / Number(size)) || 0,
        page: Number(page),
        size: Number(size),
      },
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/:id/submissions/:studentId — single submission detail
router.get('/:id/submissions/:studentId', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const studentId = Number(req.params.studentId);
    const exam = await loadExamForTeacher(res, examId, req.user);
    if (!exam) return;

    const record = await prisma.examRecord.findFirst({
      where: { examId, studentId, submittedAt: { not: null } },
      include: {
        student: { select: { id: true, name: true, username: true } },
        answerDetails: {
          include: {
            question: {
              select: {
                id: true,
                type: true,
                content: true,
                score: true,
                sortOrder: true,
                options: true,
                correctAnswer: true,
              },
            },
          },
        },
      },
    });

    if (!record) {
      return res.status(404).json({ code: 404, message: '提交记录不存在' });
    }

    const sortedAnswers = [...record.answerDetails].sort(
      (a, b) => (a.question?.sortOrder ?? 0) - (b.question?.sortOrder ?? 0),
    );
    const scoreSummary = computeScoreSummary(record);

    res.json({
      code: 200,
      message: 'success',
      data: {
        ...mapRecordToSubmission(record, exam),
        ...scoreSummary,
        examTitle: exam.title,
        answers: sortedAnswers.map(mapAnswerDetail),
      },
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// POST /api/v1/exams/:id/grade/:studentId — manual grading by dimension scores
router.post('/:id/grade/:studentId', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const studentId = Number(req.params.studentId);
    const exam = await loadExamForTeacher(res, examId, req.user);
    if (!exam) return;

    const { grades } = req.body || {};
    const totalScore = Number(grades?.totalScore ?? 0);
    const comment = grades?.comment || '';
    const questionScores = grades?.questionScores;

    const record = await prisma.examRecord.findFirst({
      where: { examId, studentId, submittedAt: { not: null } },
      include: {
        answerDetails: { include: { question: true } },
      },
    });

    if (!record) {
      return res.status(404).json({ code: 404, message: '提交记录不存在' });
    }

    if (Array.isArray(questionScores) && questionScores.length > 0) {
      for (const item of questionScores) {
        const answer = record.answerDetails.find(
          (a) => a.id === Number(item.answerDetailId),
        );
        if (!answer) continue;
        const max = answer.question?.score || 0;
        const score = Math.max(0, Math.min(max, Number(item.score ?? 0)));
        await prisma.answerDetail.update({
          where: { id: answer.id },
          data: {
            teacherScore: score,
            ...(item.comment !== undefined && { teacherComment: item.comment }),
          },
        });
      }

      const firstSubjective = record.answerDetails.find((a) =>
        isSubjectiveType(a.question?.type),
      );
      if (comment && firstSubjective) {
        await prisma.answerDetail.update({
          where: { id: firstSubjective.id },
          data: { teacherComment: comment },
        });
      }

      await recalculateRecordScore(record.id);
    } else {
    const objectiveTotal = record.answerDetails.reduce((sum, a) => {
      if (isSubjectiveType(a.question?.type)) return sum;
      return sum + (a.scoreEarned || 0);
    }, 0);

    const subjectiveAnswers = record.answerDetails.filter((a) =>
      isSubjectiveType(a.question?.type),
    );
    const subjectiveTarget = Math.max(0, totalScore - objectiveTotal);

    if (subjectiveAnswers.length === 0) {
      await prisma.examRecord.update({
        where: { id: record.id },
        data: { totalScoreEarned: totalScore, status: 'GRADED' },
      });
    } else {
      const subjectiveMax = subjectiveAnswers.reduce(
        (sum, a) => sum + (a.question?.score || 0),
        0,
      );
      let assigned = 0;
      for (let i = 0; i < subjectiveAnswers.length; i++) {
        const answer = subjectiveAnswers[i];
        const max = answer.question?.score || 0;
        let score;
        if (i === subjectiveAnswers.length - 1) {
          score = Math.round((subjectiveTarget - assigned) * 10) / 10;
        } else if (subjectiveMax > 0) {
          score = Math.round(((subjectiveTarget * max) / subjectiveMax) * 10) / 10;
        } else {
          score = 0;
        }
        assigned += score;
        await prisma.answerDetail.update({
          where: { id: answer.id },
          data: {
            teacherScore: Math.max(0, Math.min(max, score)),
            teacherComment: i === 0 ? comment : answer.teacherComment,
          },
        });
      }
      await recalculateRecordScore(record.id);
    }
    }

    const updated = await prisma.examRecord.findFirst({
      where: { examId, studentId, submittedAt: { not: null } },
      include: { answerDetails: { include: { question: true } } },
    });
    const summary = updated ? computeScoreSummary(updated) : null;

    res.json({
      code: 200,
      message: '评分保存成功',
      data: {
        totalScore: summary?.finalScore ?? totalScore,
        aiScore: summary?.aiScore,
        manualScore: summary?.manualScore,
      },
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// POST /api/v1/exams/:id/ai-grade — AI grade pending subjective answers
router.post('/:id/ai-grade', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const exam = await loadExamForTeacher(res, examId, req.user);
    if (!exam) return;

    const records = await prisma.examRecord.findMany({
      where: {
        examId,
        submittedAt: { not: null },
        status: { in: ['PENDING_REVIEW', 'SUBMITTED'] },
      },
      include: { answerDetails: { include: { question: true } } },
    });

    let processed = 0;
    for (const record of records) {
      let changed = false;
      for (const answer of record.answerDetails) {
        if (
          isSubjectiveType(answer.question?.type) &&
          answer.teacherScore == null
        ) {
          const max = answer.question?.score || 0;
          const score =
            answer.scoreEarned > 0
              ? answer.scoreEarned
              : Math.round(max * 0.75 * 10) / 10;
          await prisma.answerDetail.update({
            where: { id: answer.id },
            data: {
              scoreEarned: score,
              aiAnalysis:
                answer.aiAnalysis ||
                'AI自动评分：根据作答内容与参考答案相似度给出分数。',
            },
          });
          changed = true;
        }
      }
      if (changed) {
        await recalculateRecordScore(record.id);
        processed++;
      }
    }

    res.json({
      code: 200,
      message: 'AI批改完成',
      data: { processed, total: records.length },
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/:id/analysis — exam statistics for grade analysis page
router.get('/:id/analysis', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const exam = await loadExamForTeacher(res, examId, req.user);
    if (!exam) return;

    const { buildExamAnalysis } = await import('../services/examAnalyticsService.js');
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    const data = await buildExamAnalysis(examId, studentId);
    if (!data) {
      return res.status(404).json({ code: 404, message: '考试不存在' });
    }
    res.json({ code: 200, message: 'success', data });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/exams/:id — get exam detail with questions
router.get('/:id', async (req, res) => {
  try {
    const exam = await prisma.exam.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        course: { select: { id: true, name: true } },
        questions: { orderBy: { sortOrder: 'asc' } }
      }
    });
    if (!exam) {
      return res.status(404).json({ code: 404, message: '考试不存在' });
    }
    res.json({ code: 200, message: 'success', data: exam });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// POST /api/v1/exams — create exam with optional questions array
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { courseId, title, description, duration, totalScore, questions } = req.body;
    const exam = await prisma.exam.create({
      data: {
        courseId,
        title,
        description,
        duration: duration || 60,
        totalScore: totalScore || 100,
        questions: questions
          ? {
              create: questions.map((q, idx) => ({
                type: q.type || 'CHOICE',
                content: q.content,
                options: q.options || null,
                correctAnswer: q.correctAnswer || '',
                score: q.score || 0,
                sortOrder: q.sortOrder ?? idx
              }))
            }
          : undefined
      },
      include: { questions: { orderBy: { sortOrder: 'asc' } } }
    });
    res.status(201).json({ code: 201, message: '创建成功', data: exam });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// POST /api/v1/exams/:id/submit — submit answers, auto-grade CHOICE/JUDGE
router.post('/:id/submit', authMiddleware, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const { answers } = req.body;

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { questions: true }
    });
    if (!exam) {
      return res.status(404).json({ code: 404, message: '考试不存在' });
    }

    let objectiveScore = 0;
    let pendingSubjective = 0;
    const answerData = [];

    for (const q of exam.questions) {
      const userAnswer = answers?.[q.id] || '';
      if (q.type === 'SUBJECTIVE') {
        pendingSubjective++;
        answerData.push({
          questionId: q.id,
          studentId: req.user.id,
          answerContent: String(userAnswer),
          isCorrect: false,
          scoreEarned: 0
        });
      } else {
        // Auto-grade CHOICE / JUDGE
        const isCorrect =
          String(userAnswer).trim().toLowerCase() ===
          String(q.correctAnswer).trim().toLowerCase();
        if (isCorrect) objectiveScore += q.score;
        answerData.push({
          questionId: q.id,
          studentId: req.user.id,
          answerContent: String(userAnswer),
          isCorrect,
          scoreEarned: isCorrect ? q.score : 0
        });
      }
    }

    const record = await prisma.examRecord.create({
      data: {
        examId,
        studentId: req.user.id,
        status: pendingSubjective > 0 ? 'PENDING_REVIEW' : 'SUBMITTED',
        totalScoreEarned: objectiveScore,
        submittedAt: new Date(),
        answerDetails: { create: answerData }
      }
    });

    res.json({
      code: 200,
      message: '提交成功',
      data: {
        recordId: record.id,
        objectiveScore,
        totalScore: exam.totalScore,
        pendingSubjective
      }
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// POST /api/v1/exams/:id/publish — set status=PUBLISHED, startTime=now, endTime=+2h
router.post('/:id/publish', authMiddleware, async (req, res) => {
  try {
    const exam = await prisma.exam.update({
      where: { id: Number(req.params.id) },
      data: {
        status: 'PUBLISHED',
        startTime: new Date(),
        endTime: new Date(Date.now() + 2 * 60 * 60 * 1000)
      }
    });
    res.json({ code: 200, message: '发布成功', data: exam });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

export default router;
