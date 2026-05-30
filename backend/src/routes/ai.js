import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { createTask, simulateTask } from '../services/taskService.js';
import { getOwnedCourse } from '../utils/courseAccess.js';
import {
  generateTeachingSuggestions,
  loadTeachingSuggestion,
} from '../services/teachingSuggestionService.js';

const router = Router();

router.post('/syllabus/generate', authMiddleware, async (req, res) => {
  const task = await createTask('SYLLABUS_GENERATION');
  setImmediate(() => simulateTask(task.id));
  res.status(202).json({ code: 202, data: { taskId: task.id, status: 'PENDING', estimatedTime: 30 } });
});

router.post('/exam/generate', authMiddleware, async (req, res) => {
  const task = await createTask('EXAM_GENERATION');
  setImmediate(() => simulateTask(task.id));
  res.status(202).json({ code: 202, data: { taskId: task.id, status: 'PENDING', estimatedTime: 30 } });
});

router.post('/practice-assistant', authMiddleware, async (req, res) => {
  res.json({ code: 200, data: { analysis: '模拟分析结果', guidance: '模拟解题指导' } });
});

// POST /api/v1/ai/teaching-suggestion — generate from course exam analytics
router.post('/teaching-suggestion', authMiddleware, async (req, res) => {
  try {
    const courseId = Number(req.body?.courseId);
    if (!courseId) {
      return res.status(400).json({ code: 400, message: '请提供 courseId' });
    }
    const course = await getOwnedCourse(res, courseId, req.user);
    if (!course) return;

    const data = await generateTeachingSuggestions(courseId);
    if (!data) {
      return res.status(404).json({ code: 404, message: '课程不存在' });
    }
    res.json({ code: 200, message: 'success', data });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

// GET /api/v1/ai/teaching-suggestion/:courseId — last saved report
router.get('/teaching-suggestion/:courseId', authMiddleware, async (req, res) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getOwnedCourse(res, courseId, req.user);
    if (!course) return;

    const data = await loadTeachingSuggestion(courseId);
    res.json({
      code: 200,
      message: 'success',
      data: data || { courseId, courseName: course.name, suggestions: [], generatedAt: null },
    });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
});

router.get('/assistant/stream', authMiddleware, async (req, res) => {
  const { question } = req.query;
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });
  
  const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 10000);
  req.on('close', () => clearInterval(heartbeat));
  
  const words = (question || '').split('');
  for (let i = 0; i < words.length; i++) {
    res.write(`event: message\nid: evt-${String(i).padStart(5, '0')}\ndata: {"type":"text","content":"${words[i]}"}\n\n`);
    await new Promise(r => setTimeout(r, 50));
  }
  res.write(`event: done\nid: evt-${String(words.length).padStart(5, '0')}\ndata: {"type":"complete","fullText":"${question || ''}","timestamp":"${new Date().toISOString()}"}\n\n`);
  clearInterval(heartbeat);
  res.end();
});

export default router;
