import { Router } from 'express';
import prisma from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { getOwnedCourse } from '../utils/courseAccess.js';

const router = Router();

router.get('/', async (req, res) => {
  const { page = 1, size = 20, keyword } = req.query;
  const where = keyword ? { name: { contains: keyword } } : {};
  const [total, courses] = await Promise.all([
    prisma.course.count({ where }),
    prisma.course.findMany({
      where, skip: (Number(page) - 1) * Number(size), take: Number(size),
      include: { teacher: { select: { id: true, name: true } }, _count: { select: { enrollments: true } } },
      orderBy: { createdAt: 'desc' }
    })
  ]);
  res.json({ code: 200, message: 'success', data: { content: courses.map(c => ({ ...c, studentCount: c._count.enrollments })), totalElements: total, totalPages: Math.ceil(total / Number(size)), page: Number(page), size: Number(size) } });
});

router.get('/my', authMiddleware, async (req, res) => {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: req.user.id, status: 'ACTIVE' },
    include: { course: { include: { _count: { select: { enrollments: true } } } } }
  });
  res.json({ code: 200, message: 'success', data: enrollments.map(e => ({ ...e.course, studentCount: e.course._count.enrollments })) });
});

router.get('/teacher/:teacherId', async (req, res) => {
  const courses = await prisma.course.findMany({
    where: { teacherId: Number(req.params.teacherId) },
    include: { _count: { select: { enrollments: true } } }
  });
  res.json({ code: 200, message: 'success', data: courses.map(c => ({ ...c, studentCount: c._count.enrollments })) });
});

// GET /api/v1/courses/:id/exam-analysis — course-level exam analytics
router.get('/:id/exam-analysis', authMiddleware, async (req, res) => {
  try {
    const courseId = Number(req.params.id);
    const course = await getOwnedCourse(res, courseId, req.user);
    if (!course) return;

    const { buildCourseExamAnalysis } = await import('../services/examAnalyticsService.js');
    const data = await buildCourseExamAnalysis(courseId);
    if (!data) {
      return res.status(404).json({ code: 404, message: '课程不存在' });
    }
    res.json({ code: 200, message: 'success', data });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  const course = await prisma.course.findUnique({
    where: { id: Number(req.params.id) },
    include: { teacher: { select: { id: true, name: true } }, _count: { select: { enrollments: true } } }
  });
  if (!course) return res.status(404).json({ code: 404, message: '课程不存在' });
  res.json({ code: 200, message: 'success', data: { ...course, studentCount: course._count.enrollments } });
});

router.post('/', authMiddleware, async (req, res) => {
  const {
    name, subject, description, teacherId,
    semester, scheduleTime, location, credits, creditHours, objectives, maxCapacity,
  } = req.body;
  if (!name) return res.status(400).json({ code: 400, message: '课程名称不能为空' });
  const course = await prisma.course.create({
    data: {
      name,
      subject: subject || null,
      description,
      semester: semester || null,
      scheduleTime: scheduleTime || null,
      location: location || null,
      credits: credits != null ? Number(credits) : null,
      creditHours: creditHours != null ? Number(creditHours) : null,
      objectives: objectives ? JSON.stringify(objectives) : null,
      maxCapacity: maxCapacity != null ? Number(maxCapacity) : null,
      teacherId: teacherId || req.user.id,
    },
  });
  res.status(201).json({ code: 201, message: 'success', data: { courseId: course.id, ...course } });
});

router.put('/:id', authMiddleware, async (req, res) => {
  const courseId = Number(req.params.id);
  const existing = await getOwnedCourse(res, courseId, req.user);
  if (!existing) return;

  const { name, subject, description, status, semester, scheduleTime, location, credits, creditHours, objectives, maxCapacity } = req.body;
  const data = {};
  if (name !== undefined) data.name = String(name).trim();
  if (subject !== undefined) data.subject = subject ? String(subject).trim() : null;
  if (description !== undefined) data.description = description;
  if (status !== undefined) data.status = status;
  if (semester !== undefined) data.semester = semester;
  if (scheduleTime !== undefined) data.scheduleTime = scheduleTime || null;
  if (location !== undefined) data.location = location || null;
  if (credits !== undefined) data.credits = credits != null ? Number(credits) : null;
  if (creditHours !== undefined) data.creditHours = creditHours != null ? Number(creditHours) : null;
  if (objectives !== undefined) data.objectives = objectives ? JSON.stringify(objectives) : null;
  if (maxCapacity !== undefined) data.maxCapacity = maxCapacity != null ? Number(maxCapacity) : null;

  if (data.name === '') {
    return res.status(400).json({ code: 400, message: '课程名称不能为空' });
  }

  const course = await prisma.course.update({ where: { id: courseId }, data });
  res.json({ code: 200, message: 'success', data: course });
});

router.delete('/:id', authMiddleware, async (req, res) => {
  const courseId = Number(req.params.id);
  const existing = await getOwnedCourse(res, courseId, req.user);
  if (!existing) return;

  await prisma.course.update({
    where: { id: courseId },
    data: { status: 'ARCHIVED' },
  });
  res.json({ code: 200, message: 'success' });
});

router.post('/:id/enroll', authMiddleware, async (req, res) => {
  const courseId = Number(req.params.id);
  const existing = await prisma.enrollment.findUnique({ where: { studentId_courseId: { studentId: req.user.id, courseId } } });
  if (existing) return res.json({ code: 200, message: 'already enrolled' });
  await prisma.enrollment.create({ data: { studentId: req.user.id, courseId } });
  res.json({ code: 200, message: 'success' });
});

router.delete('/:id/enroll', authMiddleware, async (req, res) => {
  await prisma.enrollment.updateMany({
    where: { studentId: req.user.id, courseId: Number(req.params.id) },
    data: { status: 'DROPPED' }
  });
  res.json({ code: 200, message: 'success' });
});

// Alias: POST /:id/join → same as /:id/enroll (frontend compatibility)
router.post('/:id/join', authMiddleware, async (req, res) => {
  const courseId = Number(req.params.id);
  const existing = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId: req.user.id, courseId } }
  });
  if (existing) {
    if (existing.status === 'DROPPED') {
      await prisma.enrollment.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE' }
      });
      return res.json({ code: 200, message: 'success' });
    }
    return res.json({ code: 200, message: 'already enrolled' });
  }
  await prisma.enrollment.create({ data: { studentId: req.user.id, courseId } });
  res.json({ code: 200, message: 'success' });
});

// Alias: POST /:id/leave → same as DELETE /:id/enroll (frontend compatibility)
router.post('/:id/leave', authMiddleware, async (req, res) => {
  await prisma.enrollment.updateMany({
    where: { studentId: req.user.id, courseId: Number(req.params.id) },
    data: { status: 'DROPPED' }
  });
  res.json({ code: 200, message: 'success' });
});

export default router;
