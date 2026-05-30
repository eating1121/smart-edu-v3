import prisma from '../src/db.js';
import { resolveRecordFinalScore } from '../src/services/examScoringService.js';

/** 五题标准卷：选择/选择/判断/填空/论述 */
function row(q1, q2, q3, q4, essay, status) {
  return {
    status,
    answers: [
      { answerContent: q1.a, isCorrect: q1.ok, scoreEarned: q1.ok ? 20 : 0, aiAnalysis: q1.note || '选择题' },
      { answerContent: q2.a, isCorrect: q2.ok, scoreEarned: q2.ok ? 20 : 0, aiAnalysis: q2.note || '选择题' },
      { answerContent: q3.a, isCorrect: q3.ok, scoreEarned: q3.ok ? 20 : 0, aiAnalysis: q3.note || '判断题' },
      { answerContent: q4.a, isCorrect: q4.ok, scoreEarned: q4.ok ? 20 : 0, aiAnalysis: q4.note || '填空题' },
      {
        answerContent: essay.a,
        isCorrect: essay.earned > 0,
        scoreEarned: essay.earned,
        aiAnalysis: essay.aiNote || '论述题',
        teacherScore: essay.teacher ?? null,
        teacherComment: essay.comment ?? null,
      },
    ],
  };
}

const EXAM_VARIED_ROWS = {
  '高等数学(上)第一次月考': [
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '待完善...', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'D', ok: false }, { a: 'true', ok: true }, { a: 'sin x', ok: false }, { a: '待完善...', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '基本正确', earned: 14, aiNote: 'AI：论述尚可' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'sin x + C', ok: true }, { a: '部分正确', earned: 8, aiNote: 'AI：论述一般' }, 'GRADED'),
    row({ a: 'A', ok: false }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'cos x', ok: false }, { a: '简述', earned: 6, aiNote: 'AI：论述较弱' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '较完整', earned: 16, aiNote: 'AI初评16', teacher: 19, comment: '论证较好' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '完整', earned: 14, aiNote: 'AI初评14', teacher: 17, comment: '良好' }, 'GRADED'),
    row({ a: 'C', ok: false }, { a: 'B', ok: false }, { a: 'false', ok: false }, { a: 'x', ok: false }, { a: '未完成', earned: 0, aiNote: '未作答', teacher: 3, comment: '补考' }, 'GRADED'),
  ],
  '高等数学(上)期中考试': [
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'sin x + C', ok: true }, { a: '待批', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'A', ok: false }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x', ok: false }, { a: '待批', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'D', ok: false }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '框架对', earned: 12, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: '-cos x + C', ok: false }, { a: '有遗漏', earned: 10, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '较好', earned: 18, aiNote: 'AI初评', teacher: 20, comment: '严谨' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '优秀', earned: 17, aiNote: 'AI初评', teacher: 19, comment: '优秀' }, 'GRADED'),
    row({ a: 'C', ok: false }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'sin x + C', ok: true }, { a: '薄弱', earned: 5, aiNote: 'AI初评', teacher: 8, comment: '加强' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'B', ok: false }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '中等', earned: 11, aiNote: 'AI评分' }, 'GRADED'),
  ],
  '高等数学(上)第二次月考': [
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '待写', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'C', ok: false }, { a: 'true', ok: true }, { a: 'sin x', ok: false }, { a: '待写', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'sin x + C', ok: true }, { a: '尚可', earned: 13, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'A', ok: false }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '中等', earned: 9, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: '2x', ok: false }, { a: '一般', earned: 7, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '不错', earned: 15, aiNote: 'AI初评', teacher: 18, comment: '进步明显' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '很好', earned: 16, aiNote: 'AI初评', teacher: 20, comment: '出色' }, 'GRADED'),
    row({ a: 'D', ok: false }, { a: 'D', ok: false }, { a: 'false', ok: false }, { a: 'sin x', ok: false }, { a: '差', earned: 0, aiNote: 'AI初评', teacher: 6, comment: '需辅导' }, 'GRADED'),
  ],
  '高等数学(上)期末考试': [
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '待完善', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'B', ok: false }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '待完善', earned: 0, aiNote: '论述待批改' }, 'PENDING_REVIEW'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '较好', earned: 12, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'sin x + C', ok: true }, { a: '中等', earned: 10, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'A', ok: false }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '尚可', earned: 8, aiNote: 'AI评分' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '优秀', earned: 18, aiNote: 'AI初评', teacher: 20, comment: '期末优秀' }, 'GRADED'),
    row({ a: 'B', ok: true }, { a: 'A', ok: true }, { a: 'true', ok: true }, { a: 'sin x + C', ok: true }, { a: '良好', earned: 15, aiNote: 'AI初评', teacher: 17, comment: '良好' }, 'GRADED'),
    row({ a: 'C', ok: false }, { a: 'A', ok: true }, { a: 'false', ok: false }, { a: 'cos x', ok: false }, { a: '较弱', earned: 0, aiNote: 'AI初评', teacher: 4, comment: '需补考' }, 'GRADED'),
  ],
};

async function createRecord(examId, studentId, status, submittedAt, answers) {
  const questions = await prisma.question.findMany({
    where: { examId },
    orderBy: { sortOrder: 'asc' },
  });
  if (questions.length < answers.length) return null;

  const record = await prisma.examRecord.create({
    data: { examId, studentId, status, submittedAt, totalScoreEarned: 0 },
  });

  for (let i = 0; i < answers.length; i++) {
    const a = answers[i];
    await prisma.answerDetail.create({
      data: {
        examRecordId: record.id,
        questionId: questions[i].id,
        studentId,
        answerContent: a.answerContent,
        isCorrect: a.isCorrect,
        scoreEarned: a.scoreEarned,
        aiAnalysis: a.aiAnalysis || null,
        teacherScore: a.teacherScore ?? null,
        teacherComment: a.teacherComment || null,
      },
    });
  }

  const full = await prisma.examRecord.findUnique({
    where: { id: record.id },
    include: { answerDetails: { include: { question: true } } },
  });
  const finalScore = resolveRecordFinalScore(full);
  await prisma.examRecord.update({
    where: { id: record.id },
    data: { totalScoreEarned: finalScore, status: full.status === 'PENDING_REVIEW' ? full.status : 'GRADED' },
  });
  return finalScore;
}

export async function seedVariedMathExamRecords(students, baseDates) {
  const flag = await prisma.sysConfig.findUnique({ where: { key: 'seed_math_varied_v3' } });
  if (flag) {
    console.log('Varied math exam records already seeded (v3), skipping');
    return 0;
  }

  let created = 0;
  for (const [title, rows] of Object.entries(EXAM_VARIED_ROWS)) {
    const exam = await prisma.exam.findFirst({ where: { title } });
    if (!exam) continue;

    await prisma.answerDetail.deleteMany({ where: { examRecord: { examId: exam.id } } });
    await prisma.examRecord.deleteMany({ where: { examId: exam.id } });

    const baseDate = baseDates[title] || new Date('2026-03-10T10:00:00Z');
    for (let i = 0; i < rows.length && i < students.length; i++) {
      const def = rows[i];
      const submittedAt = new Date(baseDate.getTime() + i * 600000);
      await createRecord(exam.id, students[i].id, def.status, submittedAt, def.answers);
      created++;
    }
  }

  await prisma.sysConfig.upsert({
    where: { key: 'seed_math_varied_v3' },
    update: { value: '1' },
    create: { key: 'seed_math_varied_v3', value: '1' },
  });

  for (const title of Object.keys(EXAM_VARIED_ROWS)) {
    const exam = await prisma.exam.findFirst({ where: { title } });
    if (!exam?.courseId) continue;
    const records = await prisma.examRecord.findMany({
      where: { examId: exam.id, submittedAt: { not: null } },
      include: { answerDetails: { include: { question: true } } },
    });
    if (!records.length) continue;
    const scores = records.map((r) => resolveRecordFinalScore(r));
    const passCount = scores.filter((s) => s >= 60).length;
    const avg = scores.reduce((s, v) => s + v, 0) / scores.length;
    const mean = avg;
    const std = scores.length > 1
      ? Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / scores.length)
      : 0;
    const statData = {
      avgScore: Math.round(avg * 10) / 10,
      passRate: Math.round((passCount / scores.length) * 100) / 100,
      maxScore: Math.max(...scores),
      minScore: Math.min(...scores),
      studentCount: scores.length,
      stdDeviation: Math.round(std * 10) / 10,
    };
    const existingStat = await prisma.statCourseExam.findFirst({
      where: { courseId: exam.courseId, examId: exam.id },
    });
    if (existingStat) {
      await prisma.statCourseExam.update({ where: { id: existingStat.id }, data: statData });
    } else {
      await prisma.statCourseExam.create({
        data: { courseId: exam.courseId, examId: exam.id, ...statData },
      });
    }
  }

  console.log('Varied math exam records seeded (v3): ' + created);
  return created;
}
