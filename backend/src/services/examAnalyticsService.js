import prisma from '../db.js';
import {
  computeScoreSummary,
  effectiveAnswerScore,
  roundScore,
} from './examScoringService.js';

const TYPE_KNOWLEDGE = {
  CHOICE: '选择与计算',
  JUDGE: '概念辨析',
  FILL_BLANK: '公式填空',
  ESSAY: '综合论述',
  SUBJECTIVE: '综合论述',
  MULTIPLE_CHOICE: '多选综合',
};

const TYPE_DIMENSION = {
  CHOICE: '基础计算',
  JUDGE: '概念理解',
  FILL_BLANK: '公式应用',
  ESSAY: '论述表达',
  SUBJECTIVE: '论述表达',
  MULTIPLE_CHOICE: '综合分析',
};

function calcStdDeviation(values) {
  if (!values.length) return 0;
  if (values.length === 1) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return roundScore(Math.sqrt(variance));
}

function scoreRangeByPercent(pct) {
  if (pct >= 90) return '90-100';
  if (pct >= 80) return '80-89';
  if (pct >= 70) return '70-79';
  if (pct >= 60) return '60-69';
  return '0-59';
}

function buildScoreDistribution(scores, totalScore) {
  const buckets = {
    '90-100': 0,
    '80-89': 0,
    '70-79': 0,
    '60-69': 0,
    '0-59': 0,
  };
  for (const score of scores) {
    const pct = totalScore > 0 ? (score / totalScore) * 100 : 0;
    buckets[scoreRangeByPercent(pct)] += 1;
  }
  return Object.entries(buckets).map(([range, count]) => ({
    range,
    count,
    label: range,
    value: count,
  }));
}

function buildOverview(scores, totalScore, passThreshold = 0.6) {
  if (!scores.length) {
    return {
      avgScore: null,
      maxScore: null,
      minScore: null,
      passRate: null,
      stdDeviation: null,
      participantCount: 0,
    };
  }
  const passLine = totalScore * passThreshold;
  return {
    avgScore: roundScore(scores.reduce((s, v) => s + v, 0) / scores.length),
    maxScore: roundScore(Math.max(...scores)),
    minScore: roundScore(Math.min(...scores)),
    passRate: roundScore(scores.filter((s) => s >= passLine).length / scores.length),
    stdDeviation: calcStdDeviation(scores),
    participantCount: scores.length,
  };
}

/** 与批改页一致：每份答卷的有效总分 */
function effectiveRecordScore(record) {
  return computeScoreSummary(record).finalScore;
}

function buildErrorRateAnalysis(questions, records) {
  const submitted = records.filter((r) => r.submittedAt);
  return questions.map((q, index) => {
    let errorCount = 0;
    let answerCount = 0;
    const wrongMap = new Map();

    for (const record of submitted) {
      const answer = record.answerDetails.find((a) => a.questionId === q.id);
      if (!answer) continue;
      answerCount += 1;
      const max = q.score || 0;
      const earned = effectiveAnswerScore({ ...answer, question: q });
      const isWrong =
        answer.isCorrect === false ||
        (max > 0 && earned < max * 0.99);
      if (isWrong) {
        errorCount += 1;
        const key = answer.answerContent || '未作答';
        wrongMap.set(key, (wrongMap.get(key) || 0) + 1);
      }
    }

    const errorRate = answerCount > 0 ? roundScore((errorCount / answerCount) * 100) : 0;
    const typicalErrors = [...wrongMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([answer, count]) => ({
        answer,
        count,
        percentage: answerCount > 0 ? roundScore((count / answerCount) * 100) : 0,
      }));

    return {
      id: q.id,
      questionId: q.id,
      index: index + 1,
      questionNumber: index + 1,
      type: q.type,
      typeLabel: TYPE_KNOWLEDGE[q.type] || q.type,
      name: TYPE_KNOWLEDGE[q.type] || q.content?.slice(0, 20),
      knowledgePoint: TYPE_KNOWLEDGE[q.type] || '综合',
      content: q.content,
      errorRate,
      correctRate: answerCount > 0 ? roundScore(1 - errorCount / answerCount) : 0,
      errorCount,
      answerCount,
      typicalErrors,
      commonErrors: typicalErrors.map((e) => `${e.answer}(${e.count}人)`).join('；') || '-',
    };
  });
}

function buildCapabilityRadar(records, questions, studentId = null) {
  const typeScores = {};
  const typeMax = {};

  for (const q of questions) {
    const dim = TYPE_DIMENSION[q.type] || '综合能力';
    typeMax[dim] = (typeMax[dim] || 0) + (q.score || 0);
  }

  const targetRecords = studentId
    ? records.filter((r) => r.studentId === studentId && r.submittedAt)
    : records.filter((r) => r.submittedAt);

  for (const record of targetRecords) {
    for (const answer of record.answerDetails) {
      const q = questions.find((item) => item.id === answer.questionId);
      if (!q) continue;
      const dim = TYPE_DIMENSION[q.type] || '综合能力';
      const earned = effectiveAnswerScore({ ...answer, question: q });
      typeScores[dim] = (typeScores[dim] || 0) + earned;
    }
  }

  const count = targetRecords.length || 1;
  const dimensions = Object.keys(typeMax);
  return dimensions.map((name) => {
    const max = typeMax[name] * count;
    const earned = typeScores[name] || 0;
    const score = max > 0 ? roundScore((earned / max) * 100) : 0;
    return { name, label: name, score, value: score, max: 100 };
  });
}

async function loadExamWithRecords(examId) {
  return prisma.exam.findUnique({
    where: { id: examId },
    include: {
      course: { select: { id: true, name: true, teacherId: true } },
      questions: { orderBy: { sortOrder: 'asc' } },
      examRecords: {
        where: { submittedAt: { not: null } },
        include: {
          student: { select: { id: true, name: true, username: true } },
          answerDetails: { include: { question: true } },
        },
      },
    },
  });
}

export async function buildExamAnalysis(examId, studentId = null) {
  const exam = await loadExamWithRecords(examId);
  if (!exam) return null;

  const totalScore = exam.totalScore || 100;
  const summaries = exam.examRecords.map((record) => ({
    record,
    ...computeScoreSummary(record),
  }));

  const effectiveScores = summaries.map((s) => s.finalScore);
  const overview = buildOverview(effectiveScores, totalScore);
  const scoreDistribution = buildScoreDistribution(effectiveScores, totalScore);
  const errorRateData = buildErrorRateAnalysis(exam.questions, exam.examRecords);
  const capabilityRadar = buildCapabilityRadar(
    exam.examRecords,
    exam.questions,
    studentId,
  );

  const students = summaries.map(({ record, finalScore, aiScore, manualScore }) => ({
    id: record.studentId,
    studentId: record.studentId,
    name: record.student?.name || record.student?.username,
    studentName: record.student?.name || record.student?.username,
    username: record.student?.username,
    score: finalScore,
    aiScore,
    manualScore,
  }));

  return {
    examId: exam.id,
    examTitle: exam.title,
    courseId: exam.courseId,
    overview,
    overallStats: overview,
    scoreDistribution,
    errorRateData,
    errorRateAnalysis: errorRateData,
    capabilityRadar,
    abilityRadar: {
      dimensions: capabilityRadar.map((d) => d.name),
      scores: capabilityRadar.map((d) => d.score),
    },
    students,
    submissions: summaries.map(({ record, aiScore, manualScore, finalScore }) => ({
      studentId: record.studentId,
      studentName: record.student?.name || record.student?.username,
      aiScore,
      manualScore,
      finalScore,
    })),
  };
}

export async function buildCourseExamAnalysis(courseId) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      exams: { orderBy: { startTime: 'asc' } },
      enrollments: {
        where: { status: 'ACTIVE' },
        include: { student: { select: { id: true, name: true, username: true } } },
      },
    },
  });
  if (!course) return null;

  const exams = course.exams.map((e) => ({
    id: e.id,
    title: e.title,
    name: e.title,
    status: e.status,
    courseId: e.courseId,
  }));

  const scoreTrend = [];
  const allEffectiveScores = [];

  for (const exam of course.exams) {
    const analysis = await buildExamAnalysis(exam.id);
    if (!analysis?.overview?.participantCount) continue;
    scoreTrend.push({
      examId: exam.id,
      examName: exam.title,
      examTitle: exam.title,
      date: exam.startTime,
      avgScore: analysis.overview.avgScore,
      maxScore: analysis.overview.maxScore,
      minScore: analysis.overview.minScore,
    });
    const records = await prisma.examRecord.findMany({
      where: { examId: exam.id, submittedAt: { not: null } },
      include: { answerDetails: { include: { question: true } } },
    });
    records.forEach((r) => allEffectiveScores.push(effectiveRecordScore(r)));
  }

  const avgTotal = course.exams[0]?.totalScore || 100;
  const overview = buildOverview(allEffectiveScores, avgTotal);

  const students = course.enrollments.map((e) => ({
    id: e.student.id,
    studentId: e.student.id,
    name: e.student.name || e.student.username,
    studentName: e.student.name || e.student.username,
    username: e.student.username,
  }));

  return {
    courseId,
    courseName: course.name,
    exams,
    overview,
    overallStats: overview,
    scoreTrend,
    students,
    scoreDistribution: buildScoreDistribution(allEffectiveScores, avgTotal),
    errorRateData: [],
    capabilityRadar: [],
  };
}
