import prisma from '../src/db.js';
import bcrypt from 'bcryptjs';

async function main() {
  const hashAdmin = await bcrypt.hash('admin123', 10);
  const hashTeacher = await bcrypt.hash('teacher123', 10);
  const hashStudent = await bcrypt.hash('student123', 10);

  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: { username: 'admin', password: hashAdmin, name: '管理员', role: 'ADMIN' },
  });
  const teacherUser = await prisma.user.upsert({
    where: { username: 'teacher' },
    update: {},
    create: { username: 'teacher', password: hashTeacher, name: '张老师', role: 'TEACHER' },
  });
  const studentUser = await prisma.user.upsert({
    where: { username: 'student' },
    update: {},
    create: { username: 'student', password: hashStudent, name: '李同学', role: 'STUDENT' },
  });

  await prisma.sysConfig.upsert({
    where: { key: 'model_version' },
    update: {},
    create: { key: 'model_version', value: '1.0.0' },
  });
  await prisma.sysConfig.upsert({
    where: { key: 'model_name' },
    update: {},
    create: { key: 'model_name', value: 'deepseek-chat' },
  });
  await prisma.sysConfig.upsert({
    where: { key: 'max_upload_size_mb' },
    update: { value: '200' },
    create: { key: 'max_upload_size_mb', value: '200' },
  });

  // -- Resource seeds --
  const existingResources = await prisma.resource.count();
  if (existingResources === 0) {
    const resources = [
      { title: '《软件安全》第1章 安全概述', author: '李教授', subject: '软件安全', resourceType: '知识库', fileUrl: '/uploads/software-security-ch1.pdf', fileSize: 2_048_000, status: 'APPROVED', downloadCount: 128, uploadedBy: adminUser.id },
      { title: '软件安全期中考试', author: '李教授', subject: '软件安全', resourceType: '考试试卷', fileUrl: '/uploads/software-security-exam.pdf', fileSize: 512_000, status: 'APPROVED', downloadCount: 56, uploadedBy: adminUser.id },
      { title: '物理学期中试卷（2025春）', author: '王老师', subject: '物理', resourceType: '考试试卷', fileUrl: '/uploads/physics-midterm-2025.pdf', fileSize: 768_000, status: 'APPROVED', downloadCount: 34, uploadedBy: teacherUser.id },
      { title: '嵌入式Linux驱动开发指南', author: '赵工', subject: '嵌入式Linux', resourceType: '知识库', fileUrl: '/uploads/embedded-linux-driver.pdf', fileSize: 3_200_000, status: 'APPROVED', downloadCount: 92, uploadedBy: adminUser.id },
      { title: '操作系统 进程管理 教案', author: '刘教授', subject: '操作系统', resourceType: '教案', fileUrl: '/uploads/os-process-mgmt.docx', fileSize: 1_024_000, status: 'APPROVED', downloadCount: 71, uploadedBy: teacherUser.id },
      { title: 'Python程序设计基础教程', author: '陈老师', subject: '程序设计', resourceType: '知识库', fileUrl: '/uploads/python-basics.pdf', fileSize: 4_500_000, status: 'APPROVED', downloadCount: 210, uploadedBy: teacherUser.id },
      { title: '计算机网络实验指导书', author: '周老师', subject: '计算机网络', resourceType: '教案', fileUrl: '/uploads/network-lab-guide.pdf', fileSize: 1_800_000, status: 'APPROVED', downloadCount: 45, uploadedBy: teacherUser.id },
      { title: '信息隐藏技术综述', author: '吴教授', subject: '信息隐藏', resourceType: '知识库', fileUrl: '/uploads/info-hiding-survey.pdf', fileSize: 2_560_000, status: 'APPROVED', downloadCount: 33, uploadedBy: adminUser.id },
      { title: '计算机网络期末试题', author: '周老师', subject: '计算机网络', resourceType: '考试试卷', fileUrl: '/uploads/network-final-exam.pdf', fileSize: 640_000, status: 'PENDING_REVIEW', downloadCount: 0, uploadedBy: teacherUser.id },
      { title: '嵌入式Linux期末项目要求', author: '赵工', subject: '嵌入式Linux', resourceType: '教案', fileUrl: '/uploads/embedded-final-project.pdf', fileSize: 380_000, status: 'APPROVED', downloadCount: 18, uploadedBy: teacherUser.id },
    ];
    for (const r of resources) { await prisma.resource.create({ data: r }); }
    console.log('Resource seeds done (' + resources.length + ')');

    const existingPolicies = await prisma.policyDocument.count();
    if (existingPolicies === 0) {
      const policies = [
        { title: '校园网络安全管理办法', documentType: '管理制度', filePath: '/policies/campus-network-security.pdf', parseStatus: 'COMPLETED', tripleCount: 24, uploadedBy: adminUser.id },
        { title: '信息系统等级保护条例', documentType: '法律法规', filePath: '/policies/info-system-protection.pdf', parseStatus: 'COMPLETED', tripleCount: 36, uploadedBy: adminUser.id },
        { title: '数据安全管理制度', documentType: '管理制度', filePath: '/policies/data-security-mgmt.pdf', parseStatus: 'PENDING', tripleCount: 0, uploadedBy: adminUser.id },
      ];
      for (const p of policies) { await prisma.policyDocument.create({ data: p }); }
      console.log('Policy seeds done (' + policies.length + ')');
    }
  } else {
    console.log('Resources exist (' + existingResources + '), skipping resource/policy seeds');
  }

  // -- AuditLog seeds --
  const existingLogs = await prisma.auditLog.count();
  if (existingLogs === 0) {
    const logs = [
      { traceId: 'trace-' + Date.now() + '-001', userId: adminUser.id, apiEndpoint: '/api/resources', method: 'GET', responseCode: 200, executionMs: 45, aiConfidence: null, riskScore: null, isAnomalous: false },
      { traceId: 'trace-' + Date.now() + '-002', userId: teacherUser.id, apiEndpoint: '/api/resources/upload', method: 'POST', responseCode: 201, executionMs: 230, aiConfidence: 0.95, riskScore: 10, isAnomalous: false },
      { traceId: 'trace-' + Date.now() + '-003', userId: null, apiEndpoint: '/api/auth/login', method: 'POST', responseCode: 401, executionMs: 12, aiConfidence: 0.87, riskScore: 65, isAnomalous: true },
    ];
    for (const log of logs) { await prisma.auditLog.create({ data: log }); }
    console.log('AuditLog seeds done (' + logs.length + ')');
  } else {
    console.log('AuditLogs exist (' + existingLogs + '), skipping');
  }

  // ================================================================
  // NEW SEED -- Additional Users (teacher2, teacher3, student2~6)
  // ================================================================
  const teacher2User = await prisma.user.upsert({
    where: { username: 'teacher2' }, update: {},
    create: { username: 'teacher2', password: hashTeacher, name: '王老师', role: 'TEACHER' },
  });
  const teacher3User = await prisma.user.upsert({
    where: { username: 'teacher3' }, update: {},
    create: { username: 'teacher3', password: hashTeacher, name: '陈老师', role: 'TEACHER' },
  });
  const student2User = await prisma.user.upsert({
    where: { username: 'student2' }, update: {},
    create: { username: 'student2', password: hashStudent, name: '李四', role: 'STUDENT' },
  });
  const student3User = await prisma.user.upsert({
    where: { username: 'student3' }, update: {},
    create: { username: 'student3', password: hashStudent, name: '王五', role: 'STUDENT' },
  });
  const student4User = await prisma.user.upsert({
    where: { username: 'student4' }, update: {},
    create: { username: 'student4', password: hashStudent, name: '赵六', role: 'STUDENT' },
  });
  const student5User = await prisma.user.upsert({
    where: { username: 'student5' }, update: {},
    create: { username: 'student5', password: hashStudent, name: '孙七', role: 'STUDENT' },
  });
  const student6User = await prisma.user.upsert({
    where: { username: 'student6' }, update: {},
    create: { username: 'student6', password: hashStudent, name: '刘七', role: 'STUDENT' },
  });
  const extraStudents = [];
  const extraStudentDefs = [
    ['student7', '周八'], ['student8', '吴九'], ['student9', '郑十'],
    ['student10', '钱十一'], ['student11', '孙十二'], ['student12', '李十三'],
    ['student13', '王十四'], ['student14', '赵十五'], ['student15', '陈十六'],
    ['student16', '林十七'],
  ];
  for (const [username, name] of extraStudentDefs) {
    extraStudents.push(await prisma.user.upsert({
      where: { username },
      update: {},
      create: { username, password: hashStudent, name, role: 'STUDENT' },
    }));
  }
  console.log('Additional users ensured (teacher2/3, student2~16)');

  // ================================================================
  // Course seeds (6 courses)
  // ================================================================
  const existingCourses = await prisma.course.count();
  let course1, course2, course3, course4, course5, course6;
  if (existingCourses === 0) {
    course1 = await prisma.course.create({
      data: { name: '高等数学(上)', subject: '数学', teacherId: teacherUser.id, description: '高等数学上册，内容包括函数与极限、导数与微分、微分中值定理与导数的应用、不定积分与定积分' },
    });
    course2 = await prisma.course.create({
      data: { name: '大学物理', subject: '物理', teacherId: teacher2User.id, description: '大学物理课程，涵盖力学、热学、电磁学、波动光学和近代物理基础' },
    });
    course3 = await prisma.course.create({
      data: { name: '数据结构', subject: '计算机', teacherId: teacher2User.id, description: '数据结构与算法，包括线性表、栈与队列、树与二叉树、图、查找与排序算法' },
    });
    course4 = await prisma.course.create({
      data: { name: '程序设计基础', subject: '计算机', teacherId: teacher3User.id, description: '程序设计入门课程，以C语言为教学语言，讲授程序设计基本思想和方法' },
    });
    course5 = await prisma.course.create({
      data: { name: '线性代数', subject: '数学', teacherId: teacher2User.id, description: '线性代数课程，内容包括行列式、矩阵及其运算、线性方程组、向量组与线性变换' },
    });
    course6 = await prisma.course.create({
      data: { name: '软件工程', subject: '计算机', teacherId: teacher3User.id, description: '软件工程导论，涵盖软件过程模型、需求分析、系统设计、软件测试与项目管理' },
    });
    console.log('Course seeds done (6 courses)');
  } else {
    console.log('Courses exist (' + existingCourses + '), skipping');
    course1 = await prisma.course.findFirst({ where: { name: '高等数学(上)' } });
    course2 = await prisma.course.findFirst({ where: { name: '大学物理' } });
    course3 = await prisma.course.findFirst({ where: { name: '数据结构' } });
    course4 = await prisma.course.findFirst({ where: { name: '程序设计基础' } });
    course5 = await prisma.course.findFirst({ where: { name: '线性代数' } });
    course6 = await prisma.course.findFirst({ where: { name: '软件工程' } });
  }

  // ================================================================
  // Enrollment seeds (20 enrollments, each student in 2-4 courses)
  // ================================================================
  const existingEnrollments = await prisma.enrollment.count();
  if (existingEnrollments === 0) {
    const enrollData = [
      { studentId: studentUser.id, courseId: course1.id },
      { studentId: studentUser.id, courseId: course3.id },
      { studentId: studentUser.id, courseId: course4.id },
      { studentId: student2User.id, courseId: course1.id },
      { studentId: student2User.id, courseId: course2.id },
      { studentId: student2User.id, courseId: course5.id },
      { studentId: student2User.id, courseId: course6.id },
      { studentId: student3User.id, courseId: course2.id },
      { studentId: student3User.id, courseId: course3.id },
      { studentId: student3User.id, courseId: course4.id },
      { studentId: student3User.id, courseId: course6.id },
      { studentId: student4User.id, courseId: course1.id },
      { studentId: student4User.id, courseId: course5.id },
      { studentId: student4User.id, courseId: course4.id },
      { studentId: student5User.id, courseId: course2.id },
      { studentId: student5User.id, courseId: course3.id },
      { studentId: student5User.id, courseId: course5.id },
      { studentId: student6User.id, courseId: course1.id },
      { studentId: student6User.id, courseId: course2.id },
      { studentId: student6User.id, courseId: course6.id },
    ];
    for (const e of enrollData) { await prisma.enrollment.create({ data: e }); }
    console.log('Enrollment seeds done (' + enrollData.length + ')');
  } else {
    console.log('Enrollments exist (' + existingEnrollments + '), skipping');
  }

  for (const s of extraStudents) {
    await prisma.enrollment.upsert({
      where: { studentId_courseId: { studentId: s.id, courseId: course1.id } },
      update: {},
      create: { studentId: s.id, courseId: course1.id },
    });
  }

  // ================================================================
  // Exam seeds (6 exams, various statuses)
  // ================================================================
  const existingExams = await prisma.exam.count();
  let exam1, exam2, exam3, exam4, exam5, exam6;
  if (existingExams === 0) {
    exam1 = await prisma.exam.create({
      data: { courseId: course1.id, title: '高等数学(上)期中考试', description: '高等数学(上)期中考试，范围：第1~4章', duration: 120, totalScore: 100, status: 'GRADED', startTime: new Date('2026-04-15T08:00:00Z'), endTime: new Date('2026-04-15T10:00:00Z') },
    });
    exam2 = await prisma.exam.create({
      data: { courseId: course2.id, title: '大学物理单元测试（一）', description: '力学部分单元测试', duration: 90, totalScore: 100, status: 'COMPLETED', startTime: new Date('2026-05-10T14:00:00Z'), endTime: new Date('2026-05-10T15:30:00Z') },
    });
    exam3 = await prisma.exam.create({
      data: { courseId: course3.id, title: '数据结构期末考试', description: '全学期内容综合考试', duration: 120, totalScore: 100, status: 'UPCOMING', startTime: new Date('2026-06-20T08:00:00Z'), endTime: new Date('2026-06-20T10:00:00Z') },
    });
    exam4 = await prisma.exam.create({
      data: { courseId: course4.id, title: '程序设计基础期中考试', description: 'C语言基础与流程控制', duration: 120, totalScore: 100, status: 'IN_PROGRESS', startTime: new Date('2026-05-27T08:00:00Z'), endTime: new Date('2026-05-29T10:00:00Z') },
    });
    exam5 = await prisma.exam.create({
      data: { courseId: course5.id, title: '线性代数随堂测验', description: '行列式与矩阵运算随堂小测', duration: 45, totalScore: 100, status: 'DRAFT' },
    });
    exam6 = await prisma.exam.create({
      data: { courseId: course6.id, title: '软件工程项目中期检查', description: '项目中期进度汇报与答辩', duration: 120, totalScore: 100, status: 'UPCOMING', startTime: new Date('2026-06-10T09:00:00Z'), endTime: new Date('2026-06-10T11:00:00Z') },
    });
    console.log('Exam seeds done (6 exams)');
  } else {
    console.log('Exams exist (' + existingExams + '), skipping');
    exam1 = await prisma.exam.findFirst({ where: { title: { in: ['高等数学(上)期中考试', '高等数学期中考试'] } } });
    exam2 = await prisma.exam.findFirst({ where: { title: '大学物理单元测试（一）' } });
    exam3 = await prisma.exam.findFirst({ where: { title: '数据结构期末考试' } });
    exam4 = await prisma.exam.findFirst({ where: { title: '程序设计基础期中考试' } });
    exam5 = await prisma.exam.findFirst({ where: { title: '线性代数随堂测验' } });
    exam6 = await prisma.exam.findFirst({ where: { title: '软件工程项目中期检查' } });
  }

  // ================================================================
  // Question seeds (31 questions: CHOICE/JUDGE/FILL_BLANK/ESSAY/MULTIPLE_CHOICE)
  // ================================================================
  const existingQuestions = await prisma.question.count();
  if (existingQuestions === 0) {
    const questions = [
      { examId: exam1.id, type: 'CHOICE', content: '极限 sin(x)/x 当 x 趋近于 0 时的值是？', options: JSON.stringify({ A: '0', B: '1', C: '无穷大', D: '-1' }), correctAnswer: 'B', score: 20, sortOrder: 0 },
      { examId: exam1.id, type: 'CHOICE', content: '函数 f(x)=x^3 的导数是？', options: JSON.stringify({ A: '3x^2', B: 'x^2', C: '3x', D: 'x^3' }), correctAnswer: 'A', score: 20, sortOrder: 1 },
      { examId: exam1.id, type: 'JUDGE', content: '可导函数一定连续。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'true', score: 20, sortOrder: 2 },
      { examId: exam1.id, type: 'FILL_BLANK', content: '不定积分 ∫cos x dx = ______', options: null, correctAnswer: 'sin x + C', score: 20, sortOrder: 3 },
      { examId: exam1.id, type: 'ESSAY', content: '请用 ε-δ 语言叙述函数极限的定义，并举例说明。', options: null, correctAnswer: '略', score: 20, sortOrder: 4 },

      { examId: exam2.id, type: 'CHOICE', content: '牛顿第一定律又称为什么？', options: JSON.stringify({ A: '惯性定律', B: '万有引力定律', C: '作用力与反作用力定律', D: '加速度定律' }), correctAnswer: 'A', score: 20, sortOrder: 0 },
      { examId: exam2.id, type: 'CHOICE', content: '光的波长与频率的关系是？', options: JSON.stringify({ A: '波长越长频率越高', B: '波长越长频率越低', C: '两者无关', D: '以上都不对' }), correctAnswer: 'B', score: 20, sortOrder: 1 },
      { examId: exam2.id, type: 'JUDGE', content: '能量守恒定律仅适用于封闭系统。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'false', score: 20, sortOrder: 2 },
      { examId: exam2.id, type: 'FILL_BLANK', content: '真空中光速为 3 x 10^8 ______（填单位）', options: null, correctAnswer: 'm/s', score: 20, sortOrder: 3 },
      { examId: exam2.id, type: 'MULTIPLE_CHOICE', content: '以下哪些是国际单位制中的基本物理量？', options: JSON.stringify({ A: '长度', B: '质量', C: '速度', D: '时间' }), correctAnswer: 'A,B,D', score: 20, sortOrder: 4 },

      { examId: exam3.id, type: 'CHOICE', content: '栈（Stack）的特点是？', options: JSON.stringify({ A: '先进先出(FIFO)', B: '先进后出(FILO)', C: '随机访问', D: '双端操作' }), correctAnswer: 'B', score: 20, sortOrder: 0 },
      { examId: exam3.id, type: 'CHOICE', content: '二分查找的时间复杂度是？', options: JSON.stringify({ A: 'O(n)', B: 'O(n^2)', C: 'O(log n)', D: 'O(1)' }), correctAnswer: 'C', score: 20, sortOrder: 1 },
      { examId: exam3.id, type: 'JUDGE', content: '在链表中进行插入和删除操作比在数组中进行更高效。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'true', score: 20, sortOrder: 2 },
      { examId: exam3.id, type: 'FILL_BLANK', content: '二叉树的前序遍历顺序是：根节点、______、右子树。', options: null, correctAnswer: '左子树', score: 20, sortOrder: 3 },
      { examId: exam3.id, type: 'ESSAY', content: '请比较数组和链表在存储结构、插入删除操作和随机访问方面的优缺点。', options: null, correctAnswer: '略', score: 20, sortOrder: 4 },

      { examId: exam4.id, type: 'CHOICE', content: '以下哪个是C语言中合法的变量名？', options: JSON.stringify({ A: '2var', B: 'var_name', C: 'var-name', D: 'var name' }), correctAnswer: 'B', score: 20, sortOrder: 0 },
      { examId: exam4.id, type: 'CHOICE', content: 'for循环语法结构中，三个表达式分别代表？', options: JSON.stringify({ A: '初始化、条件判断、循环变量更新', B: '声明、判断、结束', C: '开始、中间、结束', D: '输入、处理、输出' }), correctAnswer: 'A', score: 20, sortOrder: 1 },
      { examId: exam4.id, type: 'JUDGE', content: '函数的实参和形参可以同名。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'true', score: 20, sortOrder: 2 },
      { examId: exam4.id, type: 'FILL_BLANK', content: 'C语言中定义符号常量的预处理命令是______。', options: null, correctAnswer: '#define', score: 20, sortOrder: 3 },
      { examId: exam4.id, type: 'MULTIPLE_CHOICE', content: '以下哪些是C语言的基本数据类型？', options: JSON.stringify({ A: 'int', B: 'float', C: 'char', D: 'string' }), correctAnswer: 'A,B,C', score: 20, sortOrder: 4 },

      { examId: exam5.id, type: 'CHOICE', content: '二阶矩阵 [a b; c d] 的行列式值为？', options: JSON.stringify({ A: 'ad-bc', B: 'ab-cd', C: 'ac-bd', D: 'a+b-c-d' }), correctAnswer: 'A', score: 20, sortOrder: 0 },
      { examId: exam5.id, type: 'CHOICE', content: '向量组线性无关的充分必要条件是？', options: JSON.stringify({ A: '秩等于向量个数', B: '秩小于向量个数', C: '行列式为零', D: '向量个数大于维数' }), correctAnswer: 'A', score: 20, sortOrder: 1 },
      { examId: exam5.id, type: 'JUDGE', content: '对称矩阵的转置等于其自身。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'true', score: 20, sortOrder: 2 },
      { examId: exam5.id, type: 'FILL_BLANK', content: 'n阶单位矩阵通常记作______。', options: null, correctAnswer: 'E', score: 20, sortOrder: 3 },
      { examId: exam5.id, type: 'JUDGE', content: '齐次线性方程组必有零解。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'true', score: 20, sortOrder: 4 },

      { examId: exam6.id, type: 'CHOICE', content: '瀑布模型的核心思想是？', options: JSON.stringify({ A: '阶段顺序执行，每个阶段有明确产出', B: '快速迭代，持续交付', C: '以用户为中心逐步演化', D: '通过原型不断修正需求' }), correctAnswer: 'A', score: 15, sortOrder: 0 },
      { examId: exam6.id, type: 'CHOICE', content: 'UML中用于描述系统功能需求的图是？', options: JSON.stringify({ A: '用例图', B: '类图', C: '时序图', D: '部署图' }), correctAnswer: 'A', score: 15, sortOrder: 1 },
      { examId: exam6.id, type: 'JUDGE', content: '敏捷开发适用于需求完全明确的项目。', options: JSON.stringify({ true: '正确', false: '错误' }), correctAnswer: 'false', score: 15, sortOrder: 2 },
      { examId: exam6.id, type: 'FILL_BLANK', content: '软件生命周期中编码完成后的下一个阶段是______。', options: null, correctAnswer: '测试', score: 15, sortOrder: 3 },
      { examId: exam6.id, type: 'MULTIPLE_CHOICE', content: '以下哪些是常见的软件开发模型？', options: JSON.stringify({ A: '瀑布模型', B: '螺旋模型', C: '喷泉模型', D: 'V模型' }), correctAnswer: 'A,B,C,D', score: 20, sortOrder: 4 },
      { examId: exam6.id, type: 'ESSAY', content: '请论述软件测试在软件开发生命周期中的重要性，并举出至少两种测试方法。', options: null, correctAnswer: '略', score: 20, sortOrder: 5 },
    ];
    for (const q of questions) { await prisma.question.create({ data: q }); }
    console.log('Question seeds done (' + questions.length + ')');
  } else {
    console.log('Questions exist (' + existingQuestions + '), skipping');
  }

  // ================================================================
  // ExamRecord & AnswerDetail seeds (11 records, 51+ answer details)
  // ================================================================
  const existingRecords = await prisma.examRecord.count();
  if (existingRecords === 0) {
    async function getExamQuestions(examId) {
      return prisma.question.findMany({ where: { examId }, orderBy: { sortOrder: 'asc' } });
    }
    async function createRecordWithAnswers(examId, studentId, status, totalScoreEarned, submittedAt, answers) {
      const record = await prisma.examRecord.create({ data: { examId, studentId, status, totalScoreEarned, submittedAt } });
      const questions = await getExamQuestions(examId);
      for (let i = 0; i < answers.length; i++) {
        const a = answers[i];
        await prisma.answerDetail.create({
          data: {
            examRecordId: record.id, questionId: questions[i].id, studentId,
            answerContent: a.answerContent, isCorrect: a.isCorrect, scoreEarned: a.scoreEarned,
            aiAnalysis: a.aiAnalysis || null, teacherScore: a.teacherScore || null, teacherComment: a.teacherComment || null,
          },
        });
      }
      return record;
    }

    // Exam 1: 高等数学期中 (GRADED)
    await createRecordWithAnswers(exam1.id, studentUser.id, 'GRADED', 80, new Date('2026-04-15T10:00:00Z'), [
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确，sin(x)/x在x→0时极限为1' },
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确，幂函数求导法则掌握良好' },
      { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念清晰，可导与连续的关系理解正确' },
      { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确，注意积分常数C' },
      { answerContent: '', isCorrect: false, scoreEarned: 0, aiAnalysis: '未作答', teacherScore: 0, teacherComment: '未作答' },
    ]);
    await createRecordWithAnswers(exam1.id, student2User.id, 'GRADED', 60, new Date('2026-04-15T09:55:00Z'), [
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
      { answerContent: 'D', isCorrect: false, scoreEarned: 0, aiAnalysis: '答案错误，x^3的导数应为3x^2，即选项A' },
      { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
      { answerContent: 'sin x', isCorrect: false, scoreEarned: 0, aiAnalysis: '缺少积分常数+C，结果应为sin x + C' },
      { answerContent: '对任意ε>0，存在δ>0使得...', isCorrect: true, scoreEarned: 20, aiAnalysis: '定义基本准确，但论证不够严密', teacherScore: 20, teacherComment: '基本正确，论证需进一步严谨' },
    ]);
    await createRecordWithAnswers(exam1.id, student4User.id, 'GRADED', 40, new Date('2026-04-15T09:30:00Z'), [
      { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '极限概念需加强，正确选项为B，sin(x)/x→1' },
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
      { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误，可导必然连续' },
      { answerContent: 'cos x + C', isCorrect: false, scoreEarned: 0, aiAnalysis: '积分公式记反了，∫cos x dx = sin x + C' },
      { answerContent: '极限定义：对任意ε>0，存在δ>0...', isCorrect: true, scoreEarned: 20, aiAnalysis: '论述框架基本正确', teacherScore: 20, teacherComment: '论证框架正确，细节需完善' },
    ]);
    await createRecordWithAnswers(exam1.id, student6User.id, 'GRADED', 60, new Date('2026-04-15T09:50:00Z'), [
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
      { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
      { answerContent: '-cos x + C', isCorrect: false, scoreEarned: 0, aiAnalysis: '错误，∫cos x dx = sin x + C' },
      { answerContent: '', isCorrect: false, scoreEarned: 0, aiAnalysis: '未作答', teacherScore: 0, teacherComment: '未完成论述' },
    ]);

    // Exam 2: 大学物理单元测试（一）(COMPLETED)
    await createRecordWithAnswers(exam2.id, student2User.id, 'COMPLETED', 60, new Date('2026-05-10T15:20:00Z'), [
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '牛顿第一定律即惯性定律，掌握正确' },
      { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '波长与频率成反比，波长越长频率越低，应选B' },
      { answerContent: 'false', isCorrect: true, scoreEarned: 20, aiAnalysis: '判断正确，能量守恒定律适用于一切系统' },
      { answerContent: 'm/s', isCorrect: true, scoreEarned: 20, aiAnalysis: '单位填写正确' },
      { answerContent: 'A,B,C', isCorrect: false, scoreEarned: 0, aiAnalysis: '速度(C)不是基本物理量，时间(D)才是，正确选项为A,B,D' },
    ]);
    await createRecordWithAnswers(exam2.id, student3User.id, 'COMPLETED', 80, new Date('2026-05-10T15:25:00Z'), [
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '牛顿第一定律掌握正确' },
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '波长频率关系理解正确' },
      { answerContent: 'true', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误，能量守恒定律适用于一切系统' },
      { answerContent: 'm/s', isCorrect: true, scoreEarned: 20, aiAnalysis: '光速单位正确' },
      { answerContent: 'A,B,D', isCorrect: true, scoreEarned: 20, aiAnalysis: '基本物理量概念掌握正确' },
    ]);
    await createRecordWithAnswers(exam2.id, student5User.id, 'COMPLETED', 40, new Date('2026-05-10T15:15:00Z'), [
      { answerContent: 'B', isCorrect: false, scoreEarned: 0, aiAnalysis: '牛顿第一定律又称惯性定律，应选A' },
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '波长频率关系正确' },
      { answerContent: 'false', isCorrect: true, scoreEarned: 20, aiAnalysis: '判断正确' },
      { answerContent: 'm', isCorrect: false, scoreEarned: 0, aiAnalysis: '光速单位应为m/s，不是只有m' },
      { answerContent: 'A,B,C', isCorrect: false, scoreEarned: 0, aiAnalysis: '速度(C)不是基本物理量，时间(D)才是' },
    ]);
    await createRecordWithAnswers(exam2.id, student6User.id, 'COMPLETED', 100, new Date('2026-05-10T15:28:00Z'), [
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '正确' },
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '正确' },
      { answerContent: 'false', isCorrect: true, scoreEarned: 20, aiAnalysis: '正确' },
      { answerContent: 'm/s', isCorrect: true, scoreEarned: 20, aiAnalysis: '正确' },
      { answerContent: 'A,B,D', isCorrect: true, scoreEarned: 20, aiAnalysis: '全部正确' },
    ]);

    // Exam 4: 程序设计基础期中考试 (IN_PROGRESS, partial answers)
    await createRecordWithAnswers(exam4.id, studentUser.id, 'IN_PROGRESS', 60, null, [
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '变量命名规则掌握正确，下划线命名合法' },
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: 'for循环三表达式理解正确' },
      { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '判断正确，形参和实参可以同名' },
      { answerContent: '#include', isCorrect: false, scoreEarned: 0, aiAnalysis: '符号常量应用#define，#include用于包含头文件' },
    ]);
    await createRecordWithAnswers(exam4.id, student3User.id, 'IN_PROGRESS', 60, null, [
      { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '变量名以字母或下划线开头，var_name合法' },
      { answerContent: 'B', isCorrect: false, scoreEarned: 0, aiAnalysis: '错误，应为初始化、条件判断、循环变量更新，选A' },
      { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '判断正确' },
      { answerContent: '#define', isCorrect: true, scoreEarned: 20, aiAnalysis: '符号常量定义正确' },
    ]);
    await createRecordWithAnswers(exam4.id, student4User.id, 'IN_PROGRESS', 20, null, [
      { answerContent: 'D', isCorrect: false, scoreEarned: 0, aiAnalysis: '变量名不能包含空格，应选B：var_name' },
      { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '变量命名规则掌握良好' },
      { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误，形参和实参同名不会冲突' },
    ]);

    console.log('ExamRecord & AnswerDetail seeds done (11 records, 51+ answers)');
  } else {
    console.log('ExamRecords exist (' + existingRecords + '), skipping');
  }

  // ================================================================
  // Document seeds (6 course documents)
  // ================================================================
  const existingDocs = await prisma.document.count();
  if (existingDocs === 0) {
    const docs = [
      { courseId: course1.id, fileName: '高等数学上册课件-第1章.pdf', fileType: 'application/pdf', fileSize: 2_560_000, fileUrl: '/uploads/math-ch1.pdf', uploadBy: teacherUser.id, downloadCount: 45 },
      { courseId: course2.id, fileName: '大学物理力学部分讲义.docx', fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileSize: 1_800_000, fileUrl: '/uploads/physics-mechanics.docx', uploadBy: teacher2User.id, downloadCount: 32 },
      { courseId: course3.id, fileName: '数据结构-线性表.pptx', fileType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fileSize: 3_200_000, fileUrl: '/uploads/ds-linear-list.pptx', uploadBy: teacherUser.id, downloadCount: 28 },
      { courseId: course4.id, fileName: 'C语言程序设计-第3章.pdf', fileType: 'application/pdf', fileSize: 1_920_000, fileUrl: '/uploads/c-programming-ch3.pdf', uploadBy: teacher3User.id, downloadCount: 53 },
      { courseId: course5.id, fileName: '线性代数-行列式运算习题集.pdf', fileType: 'application/pdf', fileSize: 980_000, fileUrl: '/uploads/linear-algebra-det-exercises.pdf', uploadBy: teacher2User.id, downloadCount: 67 },
      { courseId: course6.id, fileName: '软件工程-需求分析模板.docx', fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileSize: 640_000, fileUrl: '/uploads/se-requirement-template.docx', uploadBy: teacher3User.id, downloadCount: 39 },
    ];
    for (const d of docs) { await prisma.document.create({ data: d }); }
    console.log('Document seeds done (' + docs.length + ')');
  } else {
    console.log('Documents exist (' + existingDocs + '), skipping');
  }

  // ================================================================
  // Announcement seeds (7, some pinned, some course-specific)
  // ================================================================
  const existingAnnouncements = await prisma.announcement.count();
  if (existingAnnouncements === 0) {
    const announcements = [
      { courseId: null, title: '新学期课程安排通知', content: '各位同学，新学期将于2026年3月1日正式开始，请及时查看课表并做好准备。所有课程的教学大纲已上传至系统。', scope: 'ALL', isPinned: true, createdBy: adminUser.id },
      { courseId: null, title: '关于考试纪律的提醒', content: '为维护考试公平公正，请各位同学严格遵守考场纪律。严禁携带手机等电子设备进入考场，违者按学校规定严肃处理。', scope: 'ALL', isPinned: false, createdBy: adminUser.id },
      { courseId: course1.id, title: '高等数学期中考试安排', content: '高等数学(上)期中考试定于4月15日上午8:00-10:00在第三教学楼进行，请同学们提前15分钟到达考场。', scope: 'COURSE', isPinned: false, createdBy: teacherUser.id },
      { courseId: course2.id, title: '大学物理实验课调整通知', content: '因实验室设备维护，本周五的物理实验课调整至下周二下午，地点不变。请相互转告。', scope: 'COURSE', isPinned: false, createdBy: teacher2User.id },
      { courseId: course3.id, title: '数据结构上机实践安排', content: '本周四下午2:00-4:00在计算中心301机房进行数据结构上机实践，请提前安装好开发环境。', scope: 'COURSE', isPinned: false, createdBy: teacherUser.id },
      { courseId: null, title: '系统升级维护通知', content: '智慧教学平台将于本周六凌晨2:00-6:00进行系统升级维护，届时系统将暂时无法访问，请提前做好安排。', scope: 'ALL', isPinned: true, createdBy: adminUser.id },
      { courseId: course6.id, title: '软件工程项目分组通知', content: '请各位同学于本周五前完成项目分组，每组3-4人。分组名单提交至课程讨论区。项目选题将在下周公布。', scope: 'COURSE', isPinned: false, createdBy: teacher3User.id },
    ];
    for (const a of announcements) { await prisma.announcement.create({ data: a }); }
    console.log('Announcement seeds done (' + announcements.length + ')');
  } else {
    console.log('Announcements exist (' + existingAnnouncements + '), skipping');
  }

  // ================================================================
  // AnnouncementRead seeds (4)
  // ================================================================
  const existingReads = await prisma.announcementRead.count();
  if (existingReads === 0) {
    const ann1 = await prisma.announcement.findFirst({ where: { title: '新学期课程安排通知' } });
    const ann3 = await prisma.announcement.findFirst({ where: { title: '高等数学期中考试安排' } });
    if (ann1) {
      await prisma.announcementRead.create({ data: { announcementId: ann1.id, userId: studentUser.id, readAt: new Date('2026-02-28T10:00:00Z') } });
      await prisma.announcementRead.create({ data: { announcementId: ann1.id, userId: student2User.id, readAt: new Date('2026-02-28T11:30:00Z') } });
      await prisma.announcementRead.create({ data: { announcementId: ann1.id, userId: student3User.id, readAt: new Date('2026-02-28T09:15:00Z') } });
    }
    if (ann3) {
      await prisma.announcementRead.create({ data: { announcementId: ann3.id, userId: studentUser.id, readAt: new Date('2026-04-10T08:00:00Z') } });
    }
    console.log('AnnouncementRead seeds done');
  } else {
    console.log('AnnouncementReads exist (' + existingReads + '), skipping');
  }

  // ================================================================
  // Message seeds (12 inter-user messages)
  // ================================================================
  const existingMessages = await prisma.message.count();
  if (existingMessages === 0) {
    const messages = [
      { senderId: teacherUser.id, receiverId: studentUser.id, courseId: course1.id, content: '李同学，请按时提交高等数学第三章的课后作业，截止日期为本周五。', isRead: 1 },
      { senderId: teacherUser.id, receiverId: student2User.id, courseId: course1.id, content: '李四同学，你的高等数学实验报告需要补充数据分析部分，请修改后重新提交。', isRead: 0 },
      { senderId: studentUser.id, receiverId: teacherUser.id, courseId: course1.id, content: '张老师，请问高等数学期中考试的复习范围是否包含第五章的内容？', isRead: 1 },
      { senderId: teacher2User.id, receiverId: student2User.id, courseId: course2.id, content: '李四同学，物理实验报告已批改完成，请查看反馈意见。', isRead: 0 },
      { senderId: teacher3User.id, receiverId: student3User.id, courseId: course4.id, content: '王五同学，程序设计基础第三次作业已发布，请在系统内查看。', isRead: 1 },
      { senderId: student3User.id, receiverId: teacherUser.id, courseId: course3.id, content: '张老师，数据结构复习资料能否再发一份电子版到课程群？', isRead: 1 },
      { senderId: teacherUser.id, receiverId: student3User.id, courseId: course3.id, content: '复习资料已上传到课程资料区，请自行下载。', isRead: 0 },
      { senderId: teacher2User.id, receiverId: student5User.id, courseId: course5.id, content: '孙七同学，线性代数答疑时间调整为每周四下午3:00-5:00。', isRead: 0 },
      { senderId: student4User.id, receiverId: teacher2User.id, courseId: course5.id, content: '王老师，请问线性代数期中考试不及格的补考安排是什么时候？', isRead: 0 },
      { senderId: teacher3User.id, receiverId: studentUser.id, courseId: course4.id, content: '李同学，程序设计基础期中大作业的提交截止时间延长至下周三。', isRead: 0 },
      { senderId: adminUser.id, receiverId: teacherUser.id, courseId: null, content: '张老师，请于本周内提交本学期的教学进度表至教务处。', isRead: 1 },
      { senderId: teacherUser.id, receiverId: adminUser.id, courseId: null, content: '教学进度表已提交，请查收。', isRead: 1 },
    ];
    for (const m of messages) { await prisma.message.create({ data: m }); }
    console.log('Message seeds done (' + messages.length + ')');
  } else {
    console.log('Messages exist (' + existingMessages + '), skipping');
  }

  // ================================================================
  // KnowledgeBaseItem seeds (6)
  // ================================================================
  const existingKbItems = await prisma.knowledgeBaseItem.count();
  if (existingKbItems === 0) {
    const kbItems = [
      { courseId: course1.id, title: '极限与连续知识点总结', content: '本讲梳理了函数极限的定义、极限运算法则、两个重要极限以及函数的连续性与间断点分类。重点掌握极限的ε-δ定义和夹逼准则。', chunkCount: 8, status: 'COMPLETED' },
      { courseId: course2.id, title: '牛顿力学核心概念梳理', content: '牛顿三定律是经典力学的基础。第一定律定义了惯性系，第二定律F=ma建立了力与运动的关系，第三定律阐述了作用力与反作用力。', chunkCount: 6, status: 'COMPLETED' },
      { courseId: course3.id, title: '常见数据结构时间复杂度对比', content: '数组查找O(1)、插入删除O(n)；链表查找O(n)、插入删除O(1)；二叉树查找O(log n)；哈希表查找O(1)。', chunkCount: 5, status: 'COMPLETED' },
      { courseId: course4.id, title: 'C语言指针与数组详解', content: '指针是C语言的精髓。数组名是首元素地址常量，指针可以进行算术运算。区分指针数组和数组指针是关键难点。', chunkCount: 10, status: 'COMPLETED' },
      { courseId: course5.id, title: '矩阵运算规则总结', content: '矩阵乘法不满足交换律，满足结合律和分配律。转置运算满足(AB)^T = B^T A^T。逆矩阵存在的充要条件是行列式不为零。', chunkCount: 7, status: 'COMPLETED' },
      { courseId: course6.id, title: '软件工程需求分析模板', content: '需求分析包括功能需求和非功能需求。常用方法有面向对象分析(OOA)、结构化分析(SA)。输出文档包括SRS（软件需求规格说明书）。', chunkCount: 9, status: 'COMPLETED' },
    ];
    for (const k of kbItems) { await prisma.knowledgeBaseItem.create({ data: k }); }
    console.log('KnowledgeBaseItem seeds done (' + kbItems.length + ')');
  } else {
    console.log('KnowledgeBaseItems exist (' + existingKbItems + '), skipping');
  }

  // ================================================================
  // PromptTemplate seeds (7, covering all sceneCodes)
  // ================================================================
  const existingPrompts = await prisma.promptTemplate.count();
  if (existingPrompts === 0) {
    const prompts = [
      { sceneCode: 'syllabus', version: '1.0', content: '你是一位经验丰富的大学教师。请根据以下信息生成一份完整的教学大纲：课程名称={courseName}，学时={hours}，先修课程={prerequisite}。大纲应包含课程目标、教学内容安排、考核方式及参考书目。', compatibleModels: 'deepseek-chat,gpt-4', modifierId: adminUser.id, changeNote: '初始版本' },
      { sceneCode: 'exam', version: '1.0', content: '你是一位出题专家。请为{courseName}课程生成一份试卷，包含{questionCount}道题目。题型分布：选择题{choiceCount}道、判断题{judgeCount}道、填空题{fillCount}道、简答题{essayCount}道。难度适中，覆盖课程核心知识点。', compatibleModels: 'deepseek-chat,gpt-4', modifierId: teacherUser.id, changeNote: '初始版本' },
      { sceneCode: 'exam', version: '2.0', content: '你是一位命题专家。请生成{courseName}课程考试试卷。要求：总分100分，考试时长{duration}分钟。题型包括单选题、多选题、判断题、填空题和问答题。知识点覆盖全面，区分度良好。', compatibleModels: 'deepseek-chat', modifierId: teacher2User.id, changeNote: '优化题型结构，增加多选题' },
      { sceneCode: 'grading', version: '1.0', content: '你是一位课程助教。请根据标准答案批改以下学生答案。题目：{questionContent}。标准答案：{correctAnswer}。学生答案：{studentAnswer}。请给出评分（满分{maxScore}分）、正误判断及修改建议。', compatibleModels: 'deepseek-chat,gpt-4', modifierId: adminUser.id, changeNote: '初始版本' },
      { sceneCode: 'qa', version: '1.0', content: '你是一位课程辅导教师。请回答学生关于{courseName}课程的以下问题：{question}。回答应清晰、准确，必要时可举例说明或引用教材内容。', compatibleModels: 'deepseek-chat,gpt-4', modifierId: adminUser.id, changeNote: '初始版本' },
      { sceneCode: 'summary', version: '1.0', content: '你是一位课程助教。请根据以下课程内容生成一份简洁的知识点总结。内容：{content}。总结应突出核心概念、重点公式和关键结论，便于学生复习。', compatibleModels: 'deepseek-chat,gpt-4', modifierId: teacherUser.id, changeNote: '初始版本' },
      { sceneCode: 'other', version: '1.0', content: '你是一位智能教学助手。请根据以下上下文提供帮助：{context}。请以友好、专业的态度回复。', compatibleModels: 'deepseek-chat,gpt-4,gpt-3.5-turbo', modifierId: adminUser.id, changeNote: '通用对话模板' },
    ];
    for (const p of prompts) { await prisma.promptTemplate.create({ data: p }); }
    console.log('PromptTemplate seeds done (' + prompts.length + ')');
  } else {
    console.log('PromptTemplates exist (' + existingPrompts + '), skipping');
  }

  // ================================================================
  // StatCourseExam seeds (6)
  // ================================================================
  const existingStats = await prisma.statCourseExam.count();
  if (existingStats === 0) {
    // Exam 1 (高等数学, GRADED): 4 students, scores [80,60,40,60]
    // Exam 2 (大学物理, COMPLETED): 4 students, scores [60,80,40,100]
    // Exams 3-6: not taken yet
    const stats = [
      { courseId: course1.id, examId: exam1.id, avgScore: 60, passRate: 0.75, maxScore: 80, minScore: 40, studentCount: 4, stdDeviation: 14.14 },
      { courseId: course2.id, examId: exam2.id, avgScore: 70, passRate: 0.75, maxScore: 100, minScore: 40, studentCount: 4, stdDeviation: 22.36 },
      { courseId: course3.id, examId: exam3.id, avgScore: null, passRate: null, maxScore: null, minScore: null, studentCount: 0, stdDeviation: null },
      { courseId: course4.id, examId: exam4.id, avgScore: null, passRate: null, maxScore: null, minScore: null, studentCount: 0, stdDeviation: null },
      { courseId: course5.id, examId: exam5.id, avgScore: null, passRate: null, maxScore: null, minScore: null, studentCount: 0, stdDeviation: null },
      { courseId: course6.id, examId: exam6.id, avgScore: null, passRate: null, maxScore: null, minScore: null, studentCount: 0, stdDeviation: null },
    ];
    for (const s of stats) { await prisma.statCourseExam.create({ data: s }); }
    console.log('StatCourseExam seeds done (' + stats.length + ')');
  } else {
    console.log('StatCourseExams exist (' + existingStats + '), skipping');
  }

  // ================================================================
  // Task seeds (1 completed task)
  // ================================================================
  const existingTasks = await prisma.task.count();
  if (existingTasks === 0) {
    await prisma.task.create({
      data: { id: 'seed-task-embedding-001', type: 'EMBEDDING', status: 'COMPLETED', progress: 100, message: '知识库向量化任务已完成', result: '成功处理 156 个知识片段，生成向量维度 1536', estimatedTime: 120 },
    });
    console.log('Task seeds done (1 completed)');
  } else {
    console.log('Tasks exist (' + existingTasks + '), skipping');
  }

  // ================================================================
  // Grading demo records: 5 待批改 + 5 AI已批改（可重复执行）
  // ================================================================
  async function seedCreateRecordWithAnswers(examId, studentId, status, totalScoreEarned, submittedAt, answers) {
    const questions = await prisma.question.findMany({
      where: { examId },
      orderBy: { sortOrder: 'asc' },
    });
    const record = await prisma.examRecord.create({
      data: { examId, studentId, status, totalScoreEarned, submittedAt },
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
    return record;
  }

  const gradingExam = exam1 || await prisma.exam.findFirst({
    where: { title: { in: ['高等数学(上)期中考试', '高等数学期中考试'] } },
  });
  if (gradingExam) {
    const baseSubmitted = new Date('2026-04-16T10:00:00Z');
    const pendingDefs = [
      { user: extraStudents[0], total: 60, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误，可导必然连续' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '极限定义待完善...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ]},
      { user: extraStudents[1], total: 40, answers: [
        { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '极限题应选B' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x', isCorrect: false, scoreEarned: 0, aiAnalysis: '缺少积分常数+C' },
        { answerContent: '用ε-δ叙述...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ]},
      { user: extraStudents[2], total: 80, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '定义与举例...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ]},
      { user: extraStudents[3], total: 20, answers: [
        { answerContent: 'C', isCorrect: false, scoreEarned: 0, aiAnalysis: '极限题错误' },
        { answerContent: 'B', isCorrect: false, scoreEarned: 0, aiAnalysis: '导数题错误' },
        { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误' },
        { answerContent: 'cos x', isCorrect: false, scoreEarned: 0, aiAnalysis: '积分错误' },
        { answerContent: '尝试论述...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ]},
      { user: extraStudents[4], total: 60, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'D', isCorrect: false, scoreEarned: 0, aiAnalysis: '导数题应选A' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '部分完成论述', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ]},
    ];
    const aiGradedDefs = [
      { user: extraStudents[5], total: 75, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: 'ε-δ定义基本正确', isCorrect: true, scoreEarned: 15, aiAnalysis: 'AI自动评分：论述基本正确，论证略简。' },
      ]},
      { user: extraStudents[6], total: 85, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '定义严谨，举例恰当', isCorrect: true, scoreEarned: 5, aiAnalysis: 'AI自动评分：论述完整，细节可再加强。' },
      ]},
      { user: extraStudents[7], total: 55, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'B', isCorrect: false, scoreEarned: 0, aiAnalysis: '导数题错误' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x', isCorrect: false, scoreEarned: 0, aiAnalysis: '缺少+C' },
        { answerContent: '有框架但不完整', isCorrect: true, scoreEarned: 15, aiAnalysis: 'AI自动评分：论述有框架，论证不够严密。' },
      ]},
      { user: extraStudents[8], total: 90, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '定义准确，逻辑清晰', isCorrect: true, scoreEarned: 10, aiAnalysis: 'AI自动评分：论述质量较高。' },
      ]},
      { user: extraStudents[9], total: 65, answers: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '简述极限定义', isCorrect: true, scoreEarned: 5, aiAnalysis: 'AI自动评分：论述过简，得分偏低。' },
      ]},
    ];

    let gradingAdded = 0;
    for (let i = 0; i < pendingDefs.length; i++) {
      const def = pendingDefs[i];
      const exists = await prisma.examRecord.findFirst({
        where: { examId: gradingExam.id, studentId: def.user.id },
      });
      if (!exists) {
        await seedCreateRecordWithAnswers(
          gradingExam.id,
          def.user.id,
          'PENDING_REVIEW',
          def.total,
          new Date(baseSubmitted.getTime() + i * 600000),
          def.answers,
        );
        gradingAdded++;
      }
    }
    for (let i = 0; i < aiGradedDefs.length; i++) {
      const def = aiGradedDefs[i];
      const exists = await prisma.examRecord.findFirst({
        where: { examId: gradingExam.id, studentId: def.user.id },
      });
      if (!exists) {
        await seedCreateRecordWithAnswers(
          gradingExam.id,
          def.user.id,
          'GRADED',
          def.total,
          new Date(baseSubmitted.getTime() + (i + 5) * 600000),
          def.answers,
        );
        gradingAdded++;
      }
    }
    if (gradingAdded > 0) {
      console.log('Grading demo records added (' + gradingAdded + '): 待批改 + AI已批改');
    } else {
      console.log('Grading demo records already present, skipping');
    }
  }

  // ================================================================
  // 张老师课程扩展考试 + 批改/分析数据（可重复执行）
  // 高等数学(上)：第一次月考、期中、第二次月考、期末
  // 数据结构：第一次月考、期中、第二次月考、期末
  // ================================================================
  if (course1 && course3 && teacher2User) {
    const dsOwnedByTeacher = await prisma.course.findFirst({
      where: { id: course3.id, teacherId: teacherUser.id },
    });
    if (dsOwnedByTeacher) {
      await prisma.course.update({
        where: { id: course3.id },
        data: { teacherId: teacher2User.id },
      });
      course3 = await prisma.course.findUnique({ where: { id: course3.id } });
    }
    const legacyMidterm = await prisma.exam.findFirst({
      where: { courseId: course1.id, title: '高等数学期中考试' },
    });
    if (legacyMidterm) {
      await prisma.exam.update({
        where: { id: legacyMidterm.id },
        data: { title: '高等数学(上)期中考试' },
      });
    }

    for (const s of extraStudents) {
      await prisma.enrollment.upsert({
        where: { studentId_courseId: { studentId: s.id, courseId: course3.id } },
        update: {},
        create: { studentId: s.id, courseId: course3.id },
      });
    }

    async function ensureExam(courseId, title, description, status, startTime, endTime) {
      let exam = await prisma.exam.findFirst({ where: { courseId, title } });
      if (!exam) {
        exam = await prisma.exam.create({
          data: {
            courseId,
            title,
            description,
            duration: 120,
            totalScore: 100,
            status,
            startTime,
            endTime,
          },
        });
      }
      return exam;
    }

    async function cloneQuestions(sourceExamId, targetExamId) {
      const existing = await prisma.question.count({ where: { examId: targetExamId } });
      if (existing > 0) return;
      const source = await prisma.question.findMany({
        where: { examId: sourceExamId },
        orderBy: { sortOrder: 'asc' },
      });
      for (const q of source) {
        await prisma.question.create({
          data: {
            examId: targetExamId,
            type: q.type,
            content: q.content,
            options: q.options,
            correctAnswer: q.correctAnswer,
            score: q.score,
            sortOrder: q.sortOrder,
          },
        });
      }
    }

    async function upsertStat(courseId, examId, avgScore, passRate, maxScore, minScore, studentCount, stdDeviation) {
      const existing = await prisma.statCourseExam.findFirst({ where: { courseId, examId } });
      const data = { avgScore, passRate, maxScore, minScore, studentCount, stdDeviation };
      if (existing) {
        await prisma.statCourseExam.update({ where: { id: existing.id }, data });
      } else {
        await prisma.statCourseExam.create({ data: { courseId, examId, ...data } });
      }
    }

    const mathSource = exam1 || await prisma.exam.findFirst({
      where: { courseId: course1.id },
      include: { questions: true },
    });
    const dsSource = exam3 || await prisma.exam.findFirst({ where: { courseId: course3.id } });

    const mathExamDefs = [
      {
        title: '高等数学(上)第一次月考',
        description: '第1~2章：函数与极限、导数与微分',
        status: 'GRADED',
        start: '2026-03-10T08:00:00Z',
        end: '2026-03-10T10:00:00Z',
      },
      {
        title: '高等数学(上)期中考试',
        description: '第1~4章综合测评',
        status: 'GRADED',
        start: '2026-04-15T08:00:00Z',
        end: '2026-04-15T10:00:00Z',
      },
      {
        title: '高等数学(上)第二次月考',
        description: '第5~6章：定积分与应用',
        status: 'GRADED',
        start: '2026-05-08T08:00:00Z',
        end: '2026-05-08T10:00:00Z',
      },
      {
        title: '高等数学(上)期末考试',
        description: '全学期综合考试',
        status: 'PUBLISHED',
        start: '2026-06-18T08:00:00Z',
        end: '2026-06-18T10:00:00Z',
      },
    ];

    const dsExamDefs = [
      {
        title: '数据结构第一次月考',
        description: '线性表、栈与队列',
        status: 'GRADED',
        start: '2026-03-12T08:00:00Z',
        end: '2026-03-12T10:00:00Z',
      },
      {
        title: '数据结构期中考试',
        description: '树与二叉树、查找算法',
        status: 'GRADED',
        start: '2026-04-20T08:00:00Z',
        end: '2026-04-20T10:00:00Z',
      },
      {
        title: '数据结构第二次月考',
        description: '图、排序与哈希',
        status: 'GRADED',
        start: '2026-05-15T08:00:00Z',
        end: '2026-05-15T10:00:00Z',
      },
      {
        title: '数据结构期末考试',
        description: '全学期内容综合考试',
        status: 'GRADED',
        start: '2026-06-20T08:00:00Z',
        end: '2026-06-20T10:00:00Z',
      },
    ];

    const mathExams = [];
    for (const def of mathExamDefs) {
      const ex = await ensureExam(
        course1.id,
        def.title,
        def.description,
        def.status,
        new Date(def.start),
        new Date(def.end),
      );
      if (mathSource) await cloneQuestions(mathSource.id, ex.id);
      mathExams.push(ex);
    }

    const dsCourseForSeed = await prisma.course.findFirst({
      where: { name: '数据结构', teacherId: teacher2User.id },
    });
    const dsExams = [];
    if (dsCourseForSeed && dsSource) {
      for (const def of dsExamDefs) {
        const ex = await ensureExam(
          dsCourseForSeed.id,
          def.title,
          def.description,
          def.status,
          new Date(def.start),
          new Date(def.end),
        );
        await cloneQuestions(dsSource.id, ex.id);
        dsExams.push(ex);
      }
    }

    const mathStudents = [
      studentUser, student2User, student4User, student6User,
      ...extraStudents,
    ];
    const dsStudents = [
      studentUser, student3User, student5User,
      student2User, student4User,
      ...extraStudents.slice(0, 6),
    ];

    const mathAnswerSets = {
      pending: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '论述待批改...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ],
      ai: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: 'ε-δ定义基本正确', isCorrect: true, scoreEarned: 12, aiAnalysis: 'AI自动评分：论述基本正确。' },
      ],
      manual: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '极限计算正确' },
        { answerContent: 'A', isCorrect: true, scoreEarned: 20, aiAnalysis: '导数计算正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '概念判断正确' },
        { answerContent: 'sin x + C', isCorrect: true, scoreEarned: 20, aiAnalysis: '积分结果正确' },
        { answerContent: '定义完整', isCorrect: true, scoreEarned: 15, aiAnalysis: 'AI初评15分', teacherScore: 18, teacherComment: '论证较完整' },
      ],
      low: [
        { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '极限题错误' },
        { answerContent: 'B', isCorrect: false, scoreEarned: 0, aiAnalysis: '导数题错误' },
        { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误' },
        { answerContent: 'cos x', isCorrect: false, scoreEarned: 0, aiAnalysis: '积分错误' },
        { answerContent: '未完成', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述未完成', teacherScore: 5, teacherComment: '需补考' },
      ],
    };

    const dsAnswerSets = {
      pending: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '栈的特性掌握正确' },
        { answerContent: 'C', isCorrect: true, scoreEarned: 20, aiAnalysis: '二分查找复杂度正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '链表操作判断正确' },
        { answerContent: '左子树', isCorrect: true, scoreEarned: 20, aiAnalysis: '前序遍历填空正确' },
        { answerContent: '数组与链表对比...', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述题待批改' },
      ],
      ai: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '栈的特性掌握正确' },
        { answerContent: 'C', isCorrect: true, scoreEarned: 20, aiAnalysis: '二分查找复杂度正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '链表操作判断正确' },
        { answerContent: '左子树', isCorrect: true, scoreEarned: 20, aiAnalysis: '前序遍历填空正确' },
        { answerContent: '链表插入删除更灵活', isCorrect: true, scoreEarned: 14, aiAnalysis: 'AI自动评分：论述基本正确。' },
      ],
      manual: [
        { answerContent: 'B', isCorrect: true, scoreEarned: 20, aiAnalysis: '栈的特性掌握正确' },
        { answerContent: 'C', isCorrect: true, scoreEarned: 20, aiAnalysis: '二分查找复杂度正确' },
        { answerContent: 'true', isCorrect: true, scoreEarned: 20, aiAnalysis: '链表操作判断正确' },
        { answerContent: '左子树', isCorrect: true, scoreEarned: 20, aiAnalysis: '前序遍历填空正确' },
        { answerContent: '对比全面', isCorrect: true, scoreEarned: 16, aiAnalysis: 'AI初评16分', teacherScore: 19, teacherComment: '分析到位' },
      ],
      low: [
        { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '栈应选FILO' },
        { answerContent: 'A', isCorrect: false, scoreEarned: 0, aiAnalysis: '复杂度应为O(log n)' },
        { answerContent: 'false', isCorrect: false, scoreEarned: 0, aiAnalysis: '判断错误' },
        { answerContent: '右子树', isCorrect: false, scoreEarned: 0, aiAnalysis: '前序遍历顺序错误' },
        { answerContent: '简述', isCorrect: false, scoreEarned: 0, aiAnalysis: '论述过简', teacherScore: 8, teacherComment: '需加强' },
      ],
    };

    async function seedExamBatch(exam, students, answerSets, baseDate, examIndex) {
      const plans = [
        { key: 'pending', status: 'PENDING_REVIEW', total: 80 },
        { key: 'pending', status: 'PENDING_REVIEW', total: 60 },
        { key: 'ai', status: 'GRADED', total: 92 },
        { key: 'ai', status: 'GRADED', total: 74 },
        { key: 'ai', status: 'GRADED', total: 86 },
        { key: 'manual', status: 'GRADED', total: 98 },
        { key: 'manual', status: 'GRADED', total: 88 },
        { key: 'low', status: 'GRADED', total: 25 },
      ];
      let added = 0;
      for (let i = 0; i < plans.length && i < students.length; i++) {
        const student = students[i];
        const plan = plans[i];
        const exists = await prisma.examRecord.findFirst({
          where: { examId: exam.id, studentId: student.id },
        });
        if (exists) continue;
        const submittedAt = new Date(baseDate.getTime() + (examIndex * 86400000) + i * 600000);
        await seedCreateRecordWithAnswers(
          exam.id,
          student.id,
          plan.status,
          plan.total,
          submittedAt,
          answerSets[plan.key],
        );
        added++;
      }
      return added;
    }

    let extendedAdded = 0;
    const mathBase = new Date('2026-03-10T10:00:00Z');
    for (let i = 0; i < mathExams.length; i++) {
      extendedAdded += await seedExamBatch(mathExams[i], mathStudents, mathAnswerSets, mathBase, i);
      const recordCount = await prisma.examRecord.count({
        where: { examId: mathExams[i].id, submittedAt: { not: null } },
      });
      if (recordCount > 0) {
        const agg = await prisma.examRecord.aggregate({
          where: { examId: mathExams[i].id, submittedAt: { not: null } },
          _avg: { totalScoreEarned: true },
          _max: { totalScoreEarned: true },
          _min: { totalScoreEarned: true },
        });
        const scores = (await prisma.examRecord.findMany({
          where: { examId: mathExams[i].id, submittedAt: { not: null } },
          select: { totalScoreEarned: true },
        })).map((r) => r.totalScoreEarned);
        const passCount = scores.filter((s) => s >= 60).length;
        const avg = agg._avg.totalScoreEarned || 0;
        const mean = avg;
        const std = scores.length > 1
          ? Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / scores.length)
          : 0;
        await upsertStat(
          course1.id,
          mathExams[i].id,
          Math.round(avg * 10) / 10,
          Math.round((passCount / scores.length) * 100) / 100,
          agg._max.totalScoreEarned,
          agg._min.totalScoreEarned,
          recordCount,
          Math.round(std * 10) / 10,
        );
      }
    }

    const dsBase = new Date('2026-03-12T10:00:00Z');
    for (let i = 0; i < dsExams.length; i++) {
      extendedAdded += await seedExamBatch(dsExams[i], dsStudents, dsAnswerSets, dsBase, i);
      await prisma.exam.update({
        where: { id: dsExams[i].id },
        data: { status: 'GRADED' },
      });
      const recordCount = await prisma.examRecord.count({
        where: { examId: dsExams[i].id, submittedAt: { not: null } },
      });
      if (recordCount > 0 && dsCourseForSeed) {
        const agg = await prisma.examRecord.aggregate({
          where: { examId: dsExams[i].id, submittedAt: { not: null } },
          _avg: { totalScoreEarned: true },
          _max: { totalScoreEarned: true },
          _min: { totalScoreEarned: true },
        });
        const scores = (await prisma.examRecord.findMany({
          where: { examId: dsExams[i].id, submittedAt: { not: null } },
          select: { totalScoreEarned: true },
        })).map((r) => r.totalScoreEarned);
        const passCount = scores.filter((s) => s >= 60).length;
        const avg = agg._avg.totalScoreEarned || 0;
        const std = scores.length > 1
          ? Math.sqrt(scores.reduce((s, v) => s + (v - avg) ** 2, 0) / scores.length)
          : 0;
        await upsertStat(
          dsCourseForSeed.id,
          dsExams[i].id,
          Math.round(avg * 10) / 10,
          Math.round((passCount / scores.length) * 100) / 100,
          agg._max.totalScoreEarned,
          agg._min.totalScoreEarned,
          recordCount,
          Math.round(std * 10) / 10,
        );
      }
    }

    console.log('Teacher extended exams ensured: math=' + mathExams.length + ', ds=' + dsExams.length + ', newRecords=' + extendedAdded);

    const variedStudents = [
      studentUser, student2User, student4User, student6User,
      ...extraStudents.slice(0, 4),
    ];
    const { seedVariedMathExamRecords } = await import('./seedVariedMath.js');
    await seedVariedMathExamRecords(variedStudents, {
      '高等数学(上)第一次月考': new Date('2026-03-10T10:00:00Z'),
      '高等数学(上)期中考试': new Date('2026-04-15T09:00:00Z'),
      '高等数学(上)第二次月考': new Date('2026-05-08T10:00:00Z'),
      '高等数学(上)期末考试': new Date('2026-06-18T10:00:00Z'),
    });
  }

  const { seedCircuitChatDemo } = await import('./seedCircuitChat.js');
  await seedCircuitChatDemo();

  // ================================================================
  // Done
  // ================================================================
  console.log('Seed complete.');
  console.log('  admin / admin123');
  console.log('  teacher / teacher123');
  console.log('  student / student123');
  console.log('  teacher2 / teacher123');
  console.log('  teacher3 / teacher123');
  console.log('  student2~16 / student123');
}

main().catch(console.error).finally(() => prisma.$disconnect());
