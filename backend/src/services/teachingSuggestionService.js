import prisma from '../db.js';
import {
  buildCourseExamAnalysis,
  buildExamAnalysis,
} from './examAnalyticsService.js';

const TYPE_LABELS = {
  CHOICE: '选择题',
  JUDGE: '判断题',
  FILL_BLANK: '填空题',
  ESSAY: '解答题',
  SUBJECTIVE: '解答题',
  MULTIPLE_CHOICE: '多选题',
};

const TYPE_GROUP = {
  CHOICE: '概念与计算题',
  JUDGE: '概念判断题',
  FILL_BLANK: '公式填空题',
  ESSAY: '论述分析题',
  SUBJECTIVE: '论述分析题',
  MULTIPLE_CHOICE: '综合选择题',
};

function storageKey(courseId) {
  return `teaching_suggestion_course_${courseId}`;
}

export async function getStoredTeachingSuggestion(courseId) {
  const row = await prisma.sysConfig.findUnique({
    where: { key: storageKey(courseId) },
  });
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

async function storeTeachingSuggestion(payload) {
  const value = JSON.stringify(payload);
  await prisma.sysConfig.upsert({
    where: { key: storageKey(payload.courseId) },
    update: { value },
    create: { key: storageKey(payload.courseId), value },
  });
}

function formatPct(rate, totalScore = 100) {
  if (rate == null) return '--';
  const num = rate <= 1 ? rate * 100 : rate;
  return Math.round(num * 10) / 10;
}

function round1(n) {
  return Math.round(Number(n) * 10) / 10;
}

async function loadAllExamAnalyses(exams) {
  const list = [];
  for (const exam of exams) {
    const analysis = await buildExamAnalysis(exam.id);
    if (analysis?.overview?.participantCount > 0) {
      list.push(analysis);
    }
  }
  return list;
}

function collectErrorGroups(examAnalyses) {
  const groups = new Map();
  for (const exam of examAnalyses) {
    for (const item of exam.errorRateData || []) {
      if (item.errorRate < 20 || item.answerCount === 0) continue;
      const groupName = TYPE_GROUP[item.type] || item.typeLabel || '其他题型';
      if (!groups.has(groupName)) groups.set(groupName, []);
      const typical = (item.typicalErrors || [])
        .slice(0, 2)
        .map((e) => e.answer)
        .filter(Boolean)
        .join('、');
      groups.get(groupName).push({
        examTitle: exam.examTitle,
        questionNumber: item.questionNumber,
        knowledgePoint: item.knowledgePoint || item.typeLabel,
        errorRate: item.errorRate,
        typicalErrors: item.commonErrors || typical || '典型错误待收集',
        content: item.content,
      });
    }
  }
  for (const [, items] of groups) {
    items.sort((a, b) => b.errorRate - a.errorRate);
  }
  return groups;
}

function buildKnowledgeDiagram(weakDims, errorGroups) {
  const nodes = ['核心薄弱环节'];
  const lines = ['graph TD', '    A[核心薄弱环节]'];
  let idx = 0;
  const branches = [];

  if (weakDims.length) {
    branches.push({
      id: 'B',
      label: '基础概念',
      children: weakDims.slice(0, 2).map((d) => d.name),
    });
  }

  const essayErrors = [...errorGroups.entries()]
    .flatMap(([, items]) => items)
    .filter((e) => e.knowledgePoint?.includes('论述') || e.knowledgePoint?.includes('综合'))
    .slice(0, 2);

  if (essayErrors.length) {
    branches.push({
      id: 'C',
      label: '综合应用',
      children: essayErrors.map((e) => `${e.examTitle}第${e.questionNumber}题`),
    });
  }

  const calcErrors = [...errorGroups.entries()]
    .find(([name]) => name.includes('计算') || name.includes('填空'));
  if (calcErrors) {
    branches.push({
      id: 'D',
      label: '计算技能',
      children: calcErrors[1].slice(0, 2).map((e) => `第${e.questionNumber}题(${e.errorRate}%)`),
    });
  }

  branches.forEach((branch, i) => {
    const letter = String.fromCharCode(66 + i);
    lines.push(`    A --> ${letter}[${branch.label}]`);
    branch.children.forEach((child, j) => {
      const sub = `${letter}${j + 1}`;
      lines.push(`    ${letter} --> ${sub}[${child}]`);
    });
  });

  if (lines.length <= 2) {
    return 'graph TD\n    A[核心薄弱环节] --> B[暂无足够错题数据]\n    A --> C[请先完成更多考试批改]';
  }
  return lines.join('\n');
}

function buildReportMarkdown(payload) {
  const lines = [
    payload.title,
    '',
    `生成时间：${new Date(payload.generatedAt).toLocaleString('zh-CN')}`,
    `数据来源：成绩批改 / 成绩分析（${payload.stats?.examCount || 0} 场考试，${payload.stats?.participantCount || 0} 份答卷）`,
    '',
  ];

  for (const section of payload.sections || []) {
    lines.push(section.title, '');
    for (const item of section.items || []) {
      lines.push(item.title);
      (item.paragraphs || []).forEach((p) => lines.push(p, ''));
      (item.bullets || []).forEach((b) => lines.push(`- ${b}`));
      (item.groups || []).forEach((g) => {
        lines.push(`  ${g.label}：`);
        (g.bullets || []).forEach((b) => lines.push(`  - ${b}`));
      });
      if (item.highlight) lines.push('', item.highlight);
      if (item.diagram) {
        lines.push('', '```', item.diagram, '```', '');
      }
      lines.push('');
    }
  }

  lines.push('---', '本报告由智囊 SmartEdu 基于 DeepSeek 大模型与课程学情数据自动生成。');
  return lines.join('\n');
}

function flattenSuggestions(sections) {
  const out = [];
  for (const section of sections) {
    for (const item of section.items || []) {
      if (item.paragraphs?.length) out.push(...item.paragraphs);
      if (item.bullets?.length) out.push(...item.bullets);
      if (item.groups) {
        item.groups.forEach((g) => {
          (g.bullets || []).forEach((b) => out.push(`【${g.label}】${b}`));
        });
      }
      if (item.highlight) out.push(item.highlight);
    }
  }
  return out;
}

export async function generateTeachingSuggestions(courseId) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) return null;

  const courseAnalysis = await buildCourseExamAnalysis(courseId);
  const { overview, exams, scoreTrend } = courseAnalysis;
  const examAnalyses = await loadAllExamAnalyses(exams);
  const totalScore = 100;

  if (!overview?.participantCount) {
    const emptySections = [{
      key: 'notice',
      title: '数据提示',
      items: [{
        key: 'empty',
        title: '暂无学情数据',
        paragraphs: [
          `「${course.name}」暂无学生考试提交数据，建议先发布并完成至少一次考核后再生成改进建议。`,
          '可结合课堂互动与课后练习收集学情，再针对性调整教学节奏与重点。',
        ],
        bullets: [],
      }],
    }];
    const payload = {
      courseId,
      courseName: course.name,
      title: `${course.name}课程教学改进建议报告`,
      generatedAt: new Date().toISOString(),
      stats: { participantCount: 0, examCount: 0 },
      sections: emptySections,
      suggestions: flattenSuggestions(emptySections),
      reportMarkdown: '',
    };
    payload.reportMarkdown = buildReportMarkdown(payload);
    await storeTeachingSuggestion(payload);
    return payload;
  }

  const passPct = formatPct(overview.passRate);
  const allScores = [];
  examAnalyses.forEach((ea) => {
    (ea.students || []).forEach((s) => {
      if (s.score != null) allScores.push(s.score);
    });
  });
  const excellenceCount = allScores.filter((s) => s >= totalScore * 0.9).length;
  const excellenceRate = allScores.length
    ? round1((excellenceCount / allScores.length) * 100)
    : 0;

  const weakExams = scoreTrend
    .filter((t) => t.avgScore != null && t.avgScore < totalScore * 0.6)
    .map((t) => `「${t.examName}」平均分 ${t.avgScore}`);
  const strongExams = scoreTrend
    .filter((t) => t.avgScore != null && t.avgScore >= totalScore * 0.75)
    .map((t) => `「${t.examName}」平均分 ${t.avgScore}`);

  const latestAnalysis = examAnalyses[examAnalyses.length - 1];
  const strongQuestions = [...(latestAnalysis?.errorRateData || [])]
    .filter((e) => e.errorRate <= 15 && e.answerCount > 0)
    .sort((a, b) => a.errorRate - b.errorRate)
    .slice(0, 3);

  const weakDims = (latestAnalysis?.capabilityRadar || [])
    .filter((d) => d.score < 70)
    .sort((a, b) => a.score - b.score);

  const errorGroups = collectErrorGroups(examAnalyses);
  const trendText = scoreTrend.length >= 2
    ? (() => {
      const first = scoreTrend[0];
      const last = scoreTrend[scoreTrend.length - 1];
      if (last.avgScore > first.avgScore + 5) {
        return `历次考试平均分由 ${first.avgScore} 提升至 ${last.avgScore}，教学策略整体有效。`;
      }
      if (last.avgScore < first.avgScore - 5) {
        return `历次考试平均分由 ${first.avgScore} 下降至 ${last.avgScore}，需关注近期教学节奏与难度匹配。`;
      }
      return `历次考试平均分在 ${first.avgScore}～${last.avgScore} 之间波动，建议针对波动较大的单元做专项巩固。`;
    })()
    : null;

  const sections = [
    {
      key: 'evaluation',
      title: '一、教学效果评估',
      items: [
        {
          key: 'overall',
          title: '1. 整体成效',
          paragraphs: [
            `本课程累计 ${overview.participantCount} 份有效答卷，覆盖 ${examAnalyses.length} 场考试；平均分 ${overview.avgScore}，及格率 ${passPct}%，优秀率 ${excellenceRate}%。${Number(passPct) < 60 ? '整体成效低于预期，需重点排查高频错题与基础概念漏洞。' : Number(passPct) < 75 ? '整体成效一般，仍有较大提升空间。' : '整体成效良好，可继续巩固优势并补齐短板。'}`,
            trendText,
          ].filter(Boolean),
          bullets: weakExams.length
            ? [`需重点关注的考试：${weakExams.join('；')}`]
            : [],
        },
        {
          key: 'strengths',
          title: '2. 教学优势',
          bullets: [
            ...(strongExams.length
              ? [`以下考试表现较好：${strongExams.join('；')}`]
              : ['部分学生基础掌握扎实，客观题得分稳定']),
            ...(strongQuestions.length
              ? strongQuestions.map(
                (q) => `「${latestAnalysis.examTitle}」第 ${q.questionNumber} 题（${q.knowledgePoint}）错误率仅 ${q.errorRate}%，说明该知识点讲解到位`,
              )
              : []),
            ...(weakDims.length === 0
              ? ['各能力维度发展较为均衡']
              : []),
          ],
        },
        {
          key: 'weaknesses',
          title: '3. 薄弱环节',
          bullets: [
            ...(weakDims.length
              ? weakDims.map((d) => `能力维度「${d.name}」得分 ${d.score}，低于班级平均水平`)
              : ['暂无明显薄弱维度，建议持续跟踪']),
            ...(overview.stdDeviation > 15
              ? [`成绩标准差 ${overview.stdDeviation}，学生水平分化明显，需分层教学`]
              : []),
            ...(weakExams.length
              ? [`低分考试集中在：${weakExams.join('；')}`]
              : []),
          ],
        },
      ],
    },
    {
      key: 'diagnosis',
      title: '二、具体问题诊断（附典型错题）',
      items: [
        {
          key: 'errors',
          title: '1. 高频错误类型',
          groups: [...errorGroups.entries()].slice(0, 4).map(([label, items]) => ({
            label,
            bullets: items.slice(0, 3).map(
              (e) => `「${e.examTitle}」第 ${e.questionNumber} 题（${e.knowledgePoint}）错误率 ${e.errorRate}%；典型错误：${e.typicalErrors}`,
            ),
          })),
        },
        {
          key: 'knowledge',
          title: '2. 知识障碍点',
          diagram: buildKnowledgeDiagram(weakDims, errorGroups),
          bullets: weakDims.slice(0, 3).map(
            (d) => `「${d.name}」维度薄弱，建议从概念辨析与例题演示两方面突破`,
          ),
        },
      ],
    },
    {
      key: 'recommendations',
      title: '三、教学改进建议',
      items: [
        {
          key: 'concept',
          title: '1. 概念教学强化',
          bullets: [
            ...(errorGroups.get('概念判断题')?.slice(0, 2).map(
              (e) => `针对「${e.examTitle}」第 ${e.questionNumber} 题组织错题重讲，制作概念对照卡片`,
            ) || []),
            ...(errorGroups.get('概念与计算题')?.slice(0, 1).map(
              (e) => `对第 ${e.questionNumber} 题涉及的核心概念进行课堂即时测验`,
            ) || ['加强基础概念串讲，采用「判断-辨析-举例」三步教学法']),
          ],
          highlight: '【政策指导融入】结合增值性评价理念，对概念理解进步明显的学生给予过程性激励。',
        },
        {
          key: 'practice',
          title: '2. 实践能力培养',
          bullets: [
            ...(errorGroups.get('公式填空题')?.slice(0, 2).map(
              (e) => `「${e.examTitle}」第 ${e.questionNumber} 题（${e.knowledgePoint}）可拆分为「公式回顾→步骤演示→当堂练习」三环节`,
            ) || []),
            ...(errorGroups.get('论述分析题')?.slice(0, 2).map(
              (e) => `论述题第 ${e.questionNumber} 题建议提供答题框架模板，开展小组互评`,
            ) || ['增加案例分析与变式练习，强化知识迁移能力']),
            overview.stdDeviation > 15
              ? '实施分层作业：基础层巩固概念，提高层拓展综合应用'
              : null,
          ].filter(Boolean),
          highlight: '【政策指导融入】落实「做中学」理念，课堂留出足够时间完成当堂练习与讲评。',
        },
        {
          key: 'thinking',
          title: '3. 系统思维训练',
          bullets: [
            ...(weakDims.filter((d) => d.name.includes('论述') || d.name.includes('综合')).map(
              (d) => `针对「${d.name}」设计「审题→建模→表达」三阶段训练`,
            ) || []),
            examAnalyses.length >= 2
              ? '对比历次考试错题，梳理共性问题并编制阶段性复习清单'
              : '完成更多阶段测评后，可进一步识别系统性知识漏洞',
            '每单元结束后组织 15 分钟错题共创，由学生归纳易错原因与防范策略',
          ],
          highlight: '【政策指导融入】将系统思维培养纳入课程目标，在评价中体现综合分析能力权重。',
        },
      ],
    },
  ];

  const stats = {
    avgScore: overview.avgScore,
    passRate: passPct,
    excellenceRate,
    participantCount: overview.participantCount,
    stdDeviation: overview.stdDeviation,
    examCount: examAnalyses.length,
  };

  const payload = {
    courseId,
    courseName: course.name,
    title: `${course.name}课程教学改进建议报告`,
    generatedAt: new Date().toISOString(),
    stats,
    sections,
    suggestions: flattenSuggestions(sections),
    reportMarkdown: '',
  };
  payload.reportMarkdown = buildReportMarkdown(payload);

  await storeTeachingSuggestion(payload);
  return payload;
}

export async function loadTeachingSuggestion(courseId) {
  return getStoredTeachingSuggestion(courseId);
}
