import bcrypt from 'bcryptjs';
import prisma from '../src/db.js';

/**
 * 为「电路」课程（张老师 teacher）准备新建对话测试数据：
 * - 选课学生：student + student2~6 + 若干电路专用学生
 * - 师生聊天记录（含 teacher ↔ student 主测试账号）
 */
export async function seedCircuitChatDemo() {
  const flag = await prisma.sysConfig.findUnique({ where: { key: 'seed_circuit_chat_v1' } });
  if (flag) {
    console.log('Circuit chat demo already seeded (v1), skipping');
    return { skipped: true };
  }

  const hashStudent = await bcrypt.hash('student123', 10);
  const teacher = await prisma.user.findUnique({ where: { username: 'teacher' } });
  if (!teacher) {
    console.log('Circuit chat: teacher not found, skip');
    return { skipped: true };
  }

  let course = await prisma.course.findFirst({
    where: { name: '电路', teacherId: teacher.id },
  });
  if (!course) {
    course = await prisma.course.create({
      data: {
        name: '电路',
        subject: 'EE-CIR',
        teacherId: teacher.id,
        description: '电路分析基础：直流电路、交流电路、瞬态分析与稳态分析',
      },
    });
    console.log('Circuit chat: created course 电路 id=' + course.id);
  }

  const existingUsernames = ['student', 'student2', 'student3', 'student4', 'student5', 'student6'];
  const extraDefs = [
    ['circuit01', '黄晓峰'],
    ['circuit02', '林小雨'],
    ['circuit03', '张小华'],
    ['circuit04', '刘思远'],
  ];

  const studentUsers = [];

  for (const username of existingUsernames) {
    const u = await prisma.user.findUnique({ where: { username } });
    if (u) studentUsers.push(u);
  }

  for (const [username, name] of extraDefs) {
    const u = await prisma.user.upsert({
      where: { username },
      update: { name },
      create: { username, password: hashStudent, name, role: 'STUDENT' },
    });
    studentUsers.push(u);
  }

  let enrolled = 0;
  for (const s of studentUsers) {
    await prisma.enrollment.upsert({
      where: { studentId_courseId: { studentId: s.id, courseId: course.id } },
      update: { status: 'ACTIVE' },
      create: { studentId: s.id, courseId: course.id, status: 'ACTIVE' },
    });
    enrolled++;
  }

  const mainStudent = studentUsers.find((s) => s.username === 'student');
  const student2 = studentUsers.find((s) => s.username === 'student2');
  const student3 = studentUsers.find((s) => s.username === 'student3');
  const circuit01 = studentUsers.find((s) => s.username === 'circuit01');

  const baseTime = new Date('2026-05-28T10:00:00Z');
  const chatDefs = [
    {
      senderId: teacher.id,
      receiverId: mainStudent?.id,
      content: '李同学你好，电路分析第一章作业请于本周五前提交，有问题可在本对话中留言。',
      isRead: 1,
      offsetMin: 0,
    },
    {
      senderId: mainStudent?.id,
      receiverId: teacher.id,
      content: '张老师您好，请问作业第3题是否需要列出完整的节点电压方程？',
      isRead: 1,
      offsetMin: 15,
    },
    {
      senderId: teacher.id,
      receiverId: mainStudent?.id,
      content: '需要写出方程并简要说明求解思路即可，数值结果保留两位小数。',
      isRead: 0,
      offsetMin: 28,
    },
    {
      senderId: teacher.id,
      receiverId: student2?.id,
      content: '李四同学，上次实验报告中的戴维南等效步骤有误，请对照讲义第4章修改后重交。',
      isRead: 0,
      offsetMin: 60,
    },
    {
      senderId: student2?.id,
      receiverId: teacher.id,
      content: '好的老师，我今天晚上修改后上传，谢谢提醒。',
      isRead: 1,
      offsetMin: 75,
    },
    {
      senderId: student3?.id,
      receiverId: teacher.id,
      content: '老师，期中考试会考交流电路的相量法吗？',
      isRead: 0,
      offsetMin: 90,
    },
    {
      senderId: teacher.id,
      receiverId: student3?.id,
      content: '会考。重点掌握阻抗、导纳与功率因数校正，建议复习课件第6~7讲。',
      isRead: 0,
      offsetMin: 105,
    },
    {
      senderId: circuit01?.id,
      receiverId: teacher.id,
      content: '张老师，我想申请参加电路实验的补测，请问时间安排好了吗？',
      isRead: 0,
      offsetMin: 120,
    },
    {
      senderId: teacher.id,
      receiverId: circuit01?.id,
      content: '补测安排在下周三下午14:00，实验室A302，请提前10分钟到场。',
      isRead: 0,
      offsetMin: 135,
    },
  ].filter((m) => m.senderId && m.receiverId);

  let messagesAdded = 0;
  for (const def of chatDefs) {
    const exists = await prisma.message.findFirst({
      where: {
        courseId: course.id,
        senderId: def.senderId,
        receiverId: def.receiverId,
        content: def.content,
      },
    });
    if (exists) continue;
    await prisma.message.create({
      data: {
        senderId: def.senderId,
        receiverId: def.receiverId,
        courseId: course.id,
        content: def.content,
        isRead: def.isRead,
        createdAt: new Date(baseTime.getTime() + def.offsetMin * 60000),
      },
    });
    messagesAdded++;
  }

  await prisma.sysConfig.upsert({
    where: { key: 'seed_circuit_chat_v1' },
    update: { value: '1' },
    create: { key: 'seed_circuit_chat_v1', value: '1' },
  });

  console.log(
    `Circuit chat demo: courseId=${course.id}, enrolled=${enrolled}, messagesAdded=${messagesAdded}`,
  );
  return { courseId: course.id, enrolled, messagesAdded };
}
