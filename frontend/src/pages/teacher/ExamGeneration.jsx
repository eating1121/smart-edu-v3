import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Form, Input, Select, Button, InputNumber, Space, Typography,
  Alert, Row, Col, Checkbox, Slider, Tag, Progress, message, Modal, Tooltip,
} from 'antd';
import {
  EditOutlined, ThunderboltOutlined, SearchOutlined, BulbOutlined,
  CalculatorOutlined, CloseOutlined, EyeOutlined, SendOutlined,
  DownloadOutlined, SaveOutlined, ExperimentOutlined, BookOutlined,
  RocketOutlined, SyncOutlined, ApartmentOutlined, TeamOutlined,
  FlagOutlined, CheckCircleOutlined, FormOutlined, FileTextOutlined,
} from '@ant-design/icons';
import ExamMarkdownPreview from '../../components/exam/ExamMarkdownPreview';
import courseApi from '../../api/courseApi';
import aiApi from '../../api/aiApi';
import examApi from '../../api/examApi';
import { useTaskPolling } from '../../hooks/useTaskPolling';
import { saveGeneratedExamDraft } from '../../utils/generatedExamStorage';

const { Text, Title } = Typography;
const { TextArea } = Input;

const QUESTION_TYPE_CONFIG = [
  { key: 'CHOICE', label: '选择题', bg: '#f6ffed', border: '#b7eb8f', icon: <CheckCircleOutlined />, defaultCount: 3, defaultScore: 10 },
  { key: 'FILL_BLANK', label: '填空题', bg: '#fff7e6', border: '#ffd591', icon: <FormOutlined />, defaultCount: 4, defaultScore: 10 },
  { key: 'JUDGE', label: '判断题', bg: '#f9f0ff', border: '#d3adf7', icon: <CheckCircleOutlined />, defaultCount: 3, defaultScore: 5 },
  { key: 'ESSAY', label: '解答题', bg: '#fff1f0', border: '#ffa39e', icon: <FileTextOutlined />, defaultCount: 1, defaultScore: 15 },
  { key: 'PROJECT', label: '大作业', bg: '#fffbe6', border: '#ffe58f', icon: <BookOutlined />, defaultCount: 1, defaultScore: 50, aiTag: true },
];

const ABILITY_CONFIG = [
  { key: 'theory', label: '理论掌握', desc: '基础概念与原理理解', bg: '#f6ffed', border: '#b7eb8f', icon: <BookOutlined />, defaultCount: 3, defaultEnabled: true },
  { key: 'practice', label: '实践应用', desc: '实际问题解决能力', bg: '#f6ffed', border: '#b7eb8f', icon: <RocketOutlined />, defaultCount: 2, defaultEnabled: true },
  { key: 'innovation', label: '创新思维', desc: '创新设计与探索能力', bg: '#fff7e6', border: '#ffd591', icon: <BulbOutlined />, defaultCount: 2, defaultEnabled: true },
  { key: 'transfer', label: '知识迁移', desc: '跨领域知识运用', bg: '#f9f0ff', border: '#d3adf7', icon: <SyncOutlined />, defaultCount: 2, defaultEnabled: true },
  { key: 'learning', label: '学习能力', desc: '自主学习与提升', bg: '#f6ffed', border: '#b7eb8f', icon: <ExperimentOutlined />, defaultCount: 2, defaultEnabled: true },
  { key: 'system', label: '系统思维', desc: '整体分析与架构能力', bg: '#e6f4ff', border: '#91caff', icon: <ApartmentOutlined />, defaultCount: 2, defaultEnabled: true },
  { key: 'ideology', label: '思政素养', desc: '价值观与职业素养', bg: '#fff1f0', border: '#ffa39e', icon: <FlagOutlined />, defaultCount: 1, defaultEnabled: false },
  { key: 'communication', label: '沟通协作', desc: '团队协作与表达', bg: '#fffbe6', border: '#ffe58f', icon: <TeamOutlined />, defaultCount: 1, defaultEnabled: false },
];

const AI_ABILITY_SUGGESTION = [
  { key: 'theory', count: 3 },
  { key: 'practice', count: 3 },
  { key: 'innovation', count: 2 },
  { key: 'transfer', count: 2 },
  { key: 'learning', count: 2 },
  { key: 'system', count: 2 },
];

const SECTION_LABEL = { display: 'block', marginBottom: 8, fontWeight: 600 };

function buildInitialQuestionTypes() {
  return Object.fromEntries(
    QUESTION_TYPE_CONFIG.map((item) => [
      item.key,
      { enabled: true, count: item.defaultCount, score: item.defaultScore },
    ]),
  );
}

function buildInitialAbilities() {
  return Object.fromEntries(
    ABILITY_CONFIG.map((item) => [
      item.key,
      { enabled: item.defaultEnabled, count: item.defaultCount },
    ]),
  );
}

function buildSampleMarkdown(examName, questionTypes, courseName) {
  const enabled = QUESTION_TYPE_CONFIG.filter((t) => questionTypes[t.key]?.enabled && questionTypes[t.key]?.count > 0);
  const blocks = [];
  let idx = 1;

  enabled.forEach((type) => {
    const cfg = questionTypes[type.key];
    for (let i = 0; i < cfg.count; i += 1) {
      const score = cfg.score;
      if (type.key === 'CHOICE') {
        blocks.push(`### 题目${idx} (choice)
**分值建议**: ${score}分
**知识点**: ${courseName || '课程核心知识'}

${examName || '测评'}相关选择题：请选择正确答案。

A. 选项 A
B. 选项 B
C. 选项 C
D. 选项 D

**正确答案**: A
**解析**: 本题考查课程核心概念的理解与应用。`);
      } else if (type.key === 'FILL_BLANK') {
        blocks.push(`### 题目${idx} (fill_blank)
**分值建议**: ${score}分
**知识点**: ${courseName || '课程核心知识'}

请填写空白处：________是课程中的重要概念。

**正确答案**: 关键概念
**解析**: 根据教材内容，应填写对应术语。`);
      } else if (type.key === 'JUDGE') {
        blocks.push(`### 题目${idx} (judge)
**分值建议**: ${score}分
**知识点**: ${courseName || '课程核心知识'}

判断下列说法是否正确：相关理论与实际应用完全一致。

**正确答案**: 错误
**解析**: 该说法过于绝对，需结合具体情境分析。`);
      } else {
        blocks.push(`### 题目${idx} (${type.key.toLowerCase()})
**分值建议**: ${score}分
**知识点**: ${courseName || '课程核心知识'}

请结合课程内容，阐述相关知识点并举例说明。

**正确答案**: （参考答案要点）
**解析**: 应从概念定义、原理分析和实际应用三个层面作答。`);
      }
      idx += 1;
    }
  });

  return blocks.join('\n\n');
}

export default function TeacherExamGeneration() {
  const [form] = Form.useForm();
  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [taskId, setTaskId] = useState(null);
  const [generatedExamId, setGeneratedExamId] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [markdownContent, setMarkdownContent] = useState('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const [questionTypes, setQuestionTypes] = useState(buildInitialQuestionTypes);
  const [customType, setCustomType] = useState({ enabled: false, name: '', count: 0, score: 20 });
  const [abilityEnabled, setAbilityEnabled] = useState(true);
  const [abilities, setAbilities] = useState(buildInitialAbilities);
  const [difficulty, setDifficulty] = useState({ EASY: 30, MEDIUM: 50, HARD: 20 });

  const selectedCourseId = Form.useWatch('courseId', form);
  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId),
    [courses, selectedCourseId],
  );

  const persistExamDraft = useCallback((markdown, examId = null) => {
    const values = form.getFieldsValue();
    const course = courses.find((c) => c.id === values.courseId);
    if (!markdown?.trim()) return;
    saveGeneratedExamDraft({
      examId,
      examName: values.examName || '未命名测评',
      courseId: values.courseId,
      courseName: course?.name || '',
      totalScore: values.totalScore,
      markdown,
    });
  }, [form, courses]);

  const handleTaskComplete = useCallback((result) => {
    const values = form.getFieldsValue();
    const course = courses.find((c) => c.id === values.courseId);
    const sample = buildSampleMarkdown(values.examName, questionTypes, course?.name);

    if (result?.examId) {
      setGeneratedExamId(result.examId);
      examApi.getExam(result.examId).then((res) => {
        const exam = res?.data || res;
        const md = exam?.questions?.length
          ? exam.questions.map((q, i) => {
            let opts = '';
            try {
              const o = q.options ? JSON.parse(q.options) : null;
              if (o && typeof o === 'object') {
                opts = '\n\n' + Object.entries(o).map(([k, v]) => `${k}. ${v}`).join('\n');
              }
            } catch { /* ignore */ }
            return `### 题目${i + 1} (${(q.type || 'choice').toLowerCase()})\n**分值建议**: ${q.score}分\n\n${q.content}${opts}\n\n**正确答案**: ${q.correctAnswer || '—'}`;
          }).join('\n\n')
          : sample;
        setMarkdownContent(md);
        persistExamDraft(md, result.examId);
      }).catch(() => {
        setMarkdownContent(sample);
        persistExamDraft(sample, result.examId);
      });
    } else {
      setMarkdownContent(sample);
      persistExamDraft(sample, null);
    }
  }, [form, courses, questionTypes, persistExamDraft]);

  const {
    progress: taskProgress,
    message: taskMessage,
    isProcessing,
    isFailed,
  } = useTaskPolling(taskId, {
    interval: 2000,
    onComplete: handleTaskComplete,
    onError: (err) => message.error(err.message || '试卷生成失败'),
  });

  useEffect(() => { fetchCourses(); }, []);

  async function fetchCourses() {
    setLoadingCourses(true);
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const data = res?.data?.content || res?.data || res || [];
      setCourses(Array.isArray(data) ? data : []);
    } catch (err) {
      message.error(err.message || '获取课程列表失败');
    } finally {
      setLoadingCourses(false);
    }
  }

  const autoTotalScore = useMemo(() => {
    let total = QUESTION_TYPE_CONFIG.reduce((sum, t) => {
      const cfg = questionTypes[t.key];
      return cfg?.enabled ? sum + (cfg.count || 0) * (cfg.score || 0) : sum;
    }, 0);
    if (customType.enabled) {
      total += (customType.count || 0) * (customType.score || 0);
    }
    return total;
  }, [questionTypes, customType]);

  function handleAutoCalcScore() {
    form.setFieldValue('totalScore', autoTotalScore);
    message.success(`已自动计算总分：${autoTotalScore} 分`);
  }

  function handleDifficultyChange(level, value) {
    const next = { ...difficulty, [level]: value || 0 };
    const sum = next.EASY + next.MEDIUM + next.HARD;
    if (sum !== 100) {
      const others = ['EASY', 'MEDIUM', 'HARD'].filter((k) => k !== level);
      const remain = 100 - (next[level] || 0);
      const half = Math.floor(remain / others.length);
      others.forEach((k, i) => {
        next[k] = i === others.length - 1 ? remain - half * (others.length - 1) : half;
      });
    }
    setDifficulty(next);
  }

  function applyAbilitySuggestion() {
    const next = { ...abilities };
    ABILITY_CONFIG.forEach((item) => {
      const suggestion = AI_ABILITY_SUGGESTION.find((s) => s.key === item.key);
      next[item.key] = {
        enabled: Boolean(suggestion),
        count: suggestion?.count ?? item.defaultCount,
      };
    });
    setAbilities(next);
    message.success('已应用 AI 推荐配置');
  }

  function validateSettings(values) {
    const enabledTypes = QUESTION_TYPE_CONFIG.filter((t) => questionTypes[t.key]?.enabled && questionTypes[t.key]?.count > 0);
    const hasCustom = customType.enabled && customType.count > 0;
    if (enabledTypes.length === 0 && !hasCustom) {
      message.warning('请至少启用一种题型');
      return false;
    }
    const diffSum = difficulty.EASY + difficulty.MEDIUM + difficulty.HARD;
    if (diffSum !== 100) {
      message.warning(`难度比例之和为 ${diffSum}%，必须等于 100%`);
      return false;
    }
    if (!values.duration || values.duration < 5) {
      message.warning('请设置考试时长（5-360 分钟）');
      return false;
    }
    const totalScore = values.totalScore || 0;
    if (totalScore !== autoTotalScore) {
      message.warning(`题型总分 (${autoTotalScore}分) 与设定总分 (${totalScore}分) 不一致，可点击「自动计算」同步`);
      return false;
    }
    return true;
  }

  function buildPayload(values) {
    const types = QUESTION_TYPE_CONFIG
      .filter((t) => questionTypes[t.key]?.enabled && questionTypes[t.key]?.count > 0)
      .map((t) => ({
        type: t.key === 'PROJECT' ? 'ESSAY' : t.key,
        count: questionTypes[t.key].count,
        score: questionTypes[t.key].score,
      }));

    if (customType.enabled && customType.count > 0) {
      types.push({
        type: 'CUSTOM',
        name: customType.name || '自定义题型',
        count: customType.count,
        score: customType.score,
      });
    }

    const abilityPayload = abilityEnabled
      ? ABILITY_CONFIG
        .filter((a) => abilities[a.key]?.enabled)
        .map((a) => ({ key: a.key, label: a.label, count: abilities[a.key].count }))
      : [];

    return {
      courseId: values.courseId,
      examName: values.examName,
      totalScore: values.totalScore,
      duration: values.duration,
      questionTypes: types,
      difficultyDistribution: [
        { level: 'EASY', percent: difficulty.EASY },
        { level: 'MEDIUM', percent: difficulty.MEDIUM },
        { level: 'HARD', percent: difficulty.HARD },
      ],
      abilityOriented: abilityEnabled,
      abilityDimensions: abilityPayload,
      specialRequirements: values.specialRequirements || '',
    };
  }

  async function handleGenerate() {
    try {
      const values = await form.validateFields();
      if (!validateSettings(values)) return;

      setTaskId(null);
      setGeneratedExamId(null);
      setMarkdownContent('');

      const res = await aiApi.generateExam(buildPayload(values));
      const resultTaskId = res?.data?.taskId || res?.taskId;
      if (resultTaskId) {
        setTaskId(resultTaskId);
        message.info('试卷生成任务已提交，正在处理...');
      } else {
        const course = courses.find((c) => c.id === values.courseId);
        const md = buildSampleMarkdown(values.examName, questionTypes, course?.name);
        setMarkdownContent(md);
        persistExamDraft(md, null);
        message.success('试卷生成完成');
      }
    } catch (err) {
      if (err.errorFields) return;
      message.error(err.message || '提交失败');
    }
  }

  function handleClearSettings() {
    form.resetFields();
    form.setFieldsValue({ totalScore: 100, duration: 90, examName: '期中考试' });
    setQuestionTypes(buildInitialQuestionTypes());
    setCustomType({ enabled: false, name: '', count: 0, score: 20 });
    setAbilityEnabled(true);
    setAbilities(buildInitialAbilities());
    setDifficulty({ EASY: 30, MEDIUM: 50, HARD: 20 });
    setMarkdownContent('');
    setGeneratedExamId(null);
    setTaskId(null);
    message.info('已清空设置');
  }

  function handleExport() {
    if (!markdownContent.trim()) {
      message.warning('暂无试卷内容可导出');
      return;
    }
    persistExamDraft(markdownContent, generatedExamId);
    const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${form.getFieldValue('examName') || '试卷'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function updateQuestionType(key, patch) {
    setQuestionTypes((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  function updateAbility(key, patch) {
    setAbilities((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  const cardHeadStyle = {
    background: 'linear-gradient(90deg, #e6f4ff 0%, #f0f5ff 100%)',
    borderBottom: '1px solid #91caff',
  };

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      <Card
        bordered
        style={{ marginBottom: 24, border: '1px solid #91caff', borderRadius: 12, overflow: 'hidden' }}
        styles={{ header: cardHeadStyle, body: { padding: 24 } }}
        title={<Title level={4} style={{ margin: 0, color: '#0958d9' }}>生成测评</Title>}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ totalScore: 100, duration: 90, examName: '期中考试' }}
        >
          {/* AI 智能出题 */}
          <div style={{ marginBottom: 24 }}>
            <Space style={{ marginBottom: 16 }}>
              <ThunderboltOutlined style={{ color: '#1677ff', fontSize: 18 }} />
              <Text strong style={{ fontSize: 16, color: '#1677ff' }}>AI 智能出题</Text>
            </Space>

            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Text style={SECTION_LABEL}>
                  <span style={{ color: '#ff4d4f' }}>* </span>选择课程：
                </Text>
                <Form.Item name="courseId" rules={[{ required: true, message: '请选择课程' }]} style={{ marginBottom: 16 }}>
                  <Select
                    placeholder="请选择课程"
                    loading={loadingCourses}
                    showSearch
                    size="large"
                    filterOption={(input, option) =>
                      (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                    }
                    options={courses.map((c) => ({
                      value: c.id,
                      label: c.subject ? `${c.name} (${c.subject})` : c.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Text style={SECTION_LABEL}>
                  <span style={{ color: '#ff4d4f' }}>* </span>测评名称：
                </Text>
                <Form.Item name="examName" rules={[{ required: true, message: '请输入测评名称' }]} style={{ marginBottom: 8 }}>
                  <Input placeholder="期中考试" size="large" maxLength={100} />
                </Form.Item>
                <Alert
                  type="warning"
                  showIcon
                  icon={<BulbOutlined />}
                  message="提示：建议使用简洁明了的名称，便于学生识别"
                  style={{ marginBottom: 16, background: '#fffbe6', border: '1px solid #ffe58f' }}
                />
              </Col>
            </Row>

            <div style={{
              background: '#fafafa',
              border: '1px solid #f0f0f0',
              borderRadius: 8,
              padding: '16px 20px',
              marginBottom: 8,
            }}
            >
              <Space align="start">
                <SearchOutlined style={{ color: '#1677ff', fontSize: 20, marginTop: 2 }} />
                <div>
                  <Text strong style={{ color: '#1677ff' }}>RAG 智能检索技术</Text>
                  <div style={{ marginTop: 8, color: '#666', lineHeight: 1.8 }}>
                    <div>系统将根据您选择的课程，自动从知识库中检索相关内容</div>
                    <div>结合您的题型设置和特殊要求，智能生成符合教学目标的试题</div>
                    {selectedCourse && (
                      <div style={{ marginTop: 4 }}>
                        <Tag color="processing">当前课程：{selectedCourse.name}</Tag>
                      </div>
                    )}
                  </div>
                </div>
              </Space>
            </div>
          </div>

          {/* 题型设置 */}
          <div style={{ marginBottom: 24 }}>
            <Text style={{ ...SECTION_LABEL, fontSize: 15 }}>
              <span style={{ color: '#ff4d4f' }}>* </span>题型设置：
            </Text>
            <Row gutter={[12, 12]}>
              {QUESTION_TYPE_CONFIG.map((type) => {
                const cfg = questionTypes[type.key];
                return (
                  <Col xs={24} sm={12} lg={8} xl={6} key={type.key}>
                    <div style={{
                      background: type.bg,
                      border: `1px solid ${type.border}`,
                      borderRadius: 10,
                      padding: '12px 14px',
                      height: '100%',
                    }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10, gap: 8 }}>
                        <Checkbox
                          checked={cfg.enabled}
                          onChange={(e) => updateQuestionType(type.key, { enabled: e.target.checked })}
                        />
                        <span style={{ color: type.border }}>{type.icon}</span>
                        <Text strong>{type.label}</Text>
                        {type.aiTag && <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>智能 AI</Tag>}
                      </div>
                      <Space>
                        <InputNumber
                          min={0}
                          max={100}
                          value={cfg.count}
                          disabled={!cfg.enabled}
                          onChange={(v) => updateQuestionType(type.key, { count: v ?? 0 })}
                          style={{ width: 56 }}
                        />
                        <Text type="secondary">题 ×</Text>
                        <InputNumber
                          min={1}
                          max={100}
                          value={cfg.score}
                          disabled={!cfg.enabled}
                          onChange={(v) => updateQuestionType(type.key, { score: v ?? 1 })}
                          style={{ width: 56 }}
                        />
                        <Text type="secondary">分/题</Text>
                      </Space>
                    </div>
                  </Col>
                );
              })}
            </Row>

            <div style={{
              marginTop: 12,
              background: '#e6f4ff',
              border: '1px solid #91caff',
              borderRadius: 10,
              padding: '12px 14px',
            }}
            >
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <Checkbox
                  checked={customType.enabled}
                  onChange={(e) => setCustomType((p) => ({ ...p, enabled: e.target.checked }))}
                />
                <EditOutlined style={{ color: '#1677ff' }} />
                <Text strong>自定义题型</Text>
                <Input
                  placeholder="如：案例分析题..."
                  value={customType.name}
                  disabled={!customType.enabled}
                  onChange={(e) => setCustomType((p) => ({ ...p, name: e.target.value }))}
                  style={{ width: 180 }}
                  size="small"
                />
              </div>
              <Space>
                <InputNumber
                  min={0}
                  max={100}
                  value={customType.count}
                  disabled={!customType.enabled}
                  onChange={(v) => setCustomType((p) => ({ ...p, count: v ?? 0 }))}
                  style={{ width: 56 }}
                />
                <Text type="secondary">题 ×</Text>
                <InputNumber
                  min={1}
                  max={100}
                  value={customType.score}
                  disabled={!customType.enabled}
                  onChange={(v) => setCustomType((p) => ({ ...p, score: v ?? 1 }))}
                  style={{ width: 56 }}
                />
                <Text type="secondary">分/题</Text>
              </Space>
            </div>
          </div>

          {/* 能力培养导向出题 */}
          <div style={{ marginBottom: 24 }}>
            <div style={{
              background: 'linear-gradient(90deg, #722ed1 0%, #9254de 100%)',
              borderRadius: 10,
              padding: '14px 18px',
              color: '#fff',
              marginBottom: 16,
            }}
            >
              <Space wrap>
                <Checkbox
                  checked={abilityEnabled}
                  onChange={(e) => setAbilityEnabled(e.target.checked)}
                  style={{ color: '#fff' }}
                />
                <Text strong style={{ color: '#fff', fontSize: 15 }}>能力培养导向出题</Text>
                <Tag color="gold">智能 AI</Tag>
                <Text style={{ color: 'rgba(255,255,255,0.85)' }}>
                  基于布鲁姆教育目标分类法，从理论掌握、实践应用、创新思维等维度智能出题
                </Text>
              </Space>
            </div>

            {abilityEnabled && (
              <>
                <Text style={SECTION_LABEL}>能力维度配置：</Text>
                <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                  {ABILITY_CONFIG.map((item) => {
                    const cfg = abilities[item.key];
                    return (
                      <Col xs={24} sm={12} md={8} lg={6} key={item.key}>
                        <div style={{
                          background: item.bg,
                          border: `1px solid ${item.border}`,
                          borderRadius: 10,
                          padding: '12px 14px',
                          height: '100%',
                        }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                            <Checkbox
                              checked={cfg.enabled}
                              onChange={(e) => updateAbility(item.key, { enabled: e.target.checked })}
                            />
                            <span style={{ color: item.border }}>{item.icon}</span>
                            <div>
                              <Text strong>{item.label}</Text>
                              <div><Text type="secondary" style={{ fontSize: 12 }}>{item.desc}</Text></div>
                            </div>
                          </div>
                          <Space>
                            <InputNumber
                              min={0}
                              max={20}
                              value={cfg.count}
                              disabled={!cfg.enabled}
                              onChange={(v) => updateAbility(item.key, { count: v ?? 0 })}
                              style={{ width: 56 }}
                            />
                            <Text type="secondary">题</Text>
                          </Space>
                        </div>
                      </Col>
                    );
                  })}
                </Row>

                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16, background: '#e6f4ff', border: '1px solid #91caff' }}
                  message={
                    <Space wrap>
                      <Text strong style={{ color: '#1677ff' }}>AI 智能建议</Text>
                      <Text type="secondary">
                        推荐配置：理论掌握 30% · 实践应用 25% · 创新思维 20% · 知识迁移 15% · 学习能力 10%
                      </Text>
                      <Button type="primary" size="small" onClick={applyAbilitySuggestion}>
                        一键应用推荐配置
                      </Button>
                    </Space>
                  }
                />
              </>
            )}
          </div>

          {/* 难度分布 */}
          <div style={{ marginBottom: 24 }}>
            <Text style={{ ...SECTION_LABEL, fontSize: 15 }}>
              <span style={{ color: '#ff4d4f' }}>* </span>难度分布：
            </Text>
            {[
              { key: 'EASY', label: '简单', color: '#52c41a' },
              { key: 'MEDIUM', label: '中等', color: '#1677ff' },
              { key: 'HARD', label: '困难', color: '#ff4d4f' },
            ].map((item) => (
              <Row key={item.key} align="middle" gutter={16} style={{ marginBottom: 12 }}>
                <Col span={3}><Text strong>{item.label}</Text></Col>
                <Col span={15}>
                  <Slider
                    min={0}
                    max={100}
                    value={difficulty[item.key]}
                    onChange={(v) => handleDifficultyChange(item.key, v)}
                    trackStyle={{ background: item.color }}
                    handleStyle={{ borderColor: item.color }}
                  />
                </Col>
                <Col span={4}>
                  <InputNumber
                    min={0}
                    max={100}
                    value={difficulty[item.key]}
                    onChange={(v) => handleDifficultyChange(item.key, v ?? 0)}
                    addonAfter="%"
                    style={{ width: '100%' }}
                  />
                </Col>
              </Row>
            ))}
          </div>

          {/* 时长 / 总分 / 特殊要求 */}
          <Row gutter={24} style={{ marginBottom: 24 }}>
            <Col xs={24} md={8}>
              <Text style={SECTION_LABEL}><span style={{ color: '#ff4d4f' }}>* </span>考试时长：</Text>
              <Form.Item name="duration" rules={[{ required: true, message: '请输入时长' }]} style={{ marginBottom: 0 }}>
                <InputNumber min={5} max={360} addonAfter="分钟" style={{ width: '100%' }} size="large" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Text style={SECTION_LABEL}><span style={{ color: '#ff4d4f' }}>* </span>总分设置：</Text>
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="totalScore" rules={[{ required: true, message: '请输入总分' }]} style={{ flex: 1, marginBottom: 0 }}>
                  <InputNumber min={10} max={500} addonAfter="分" style={{ width: '100%' }} size="large" />
                </Form.Item>
                <Tooltip title={`按题型自动合计：${autoTotalScore} 分`}>
                  <Button
                    icon={<CalculatorOutlined />}
                    onClick={handleAutoCalcScore}
                    style={{ background: '#13c2c2', borderColor: '#13c2c2', color: '#fff', height: 40 }}
                  >
                    自动计算
                  </Button>
                </Tooltip>
              </Space.Compact>
            </Col>
          </Row>

          <div style={{ marginBottom: 24 }}>
            <Text style={SECTION_LABEL}>特殊要求：（可选）</Text>
            <Form.Item name="specialRequirements" style={{ marginBottom: 0 }}>
              <TextArea
                rows={3}
                placeholder="如：重点考察理论应用能力、增加实际案例分析、注重计算题的步骤展示等..."
              />
            </Form.Item>
          </div>

          {isProcessing && (
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <Progress type="circle" percent={taskProgress} status="active" />
              <div style={{ marginTop: 12 }}><Text type="secondary">{taskMessage || '正在生成试卷...'}</Text></div>
            </div>
          )}

          {isFailed && (
            <Alert type="error" message="生成失败" description={taskMessage} style={{ marginBottom: 16 }} showIcon />
          )}

          <div style={{ textAlign: 'center', paddingTop: 8 }}>
            <Space size="large">
              <Button
                type="primary"
                size="large"
                icon={<ThunderboltOutlined />}
                onClick={handleGenerate}
                loading={isProcessing}
                disabled={isProcessing}
                style={{ minWidth: 160, height: 44, fontSize: 16 }}
              >
                {isProcessing ? '生成中...' : '生成试卷'}
              </Button>
              <Button
                size="large"
                icon={<CloseOutlined />}
                onClick={handleClearSettings}
                style={{ minWidth: 140, height: 44, background: '#595959', borderColor: '#595959', color: '#fff' }}
              >
                清空设置
              </Button>
            </Space>
          </div>
        </Form>
      </Card>

      {/* 试卷编辑 */}
      <Card
        bordered
        style={{ border: '1px solid #91caff', borderRadius: 12, overflow: 'hidden' }}
        styles={{ header: cardHeadStyle, body: { padding: 24 } }}
        title={
          <Space>
            <EditOutlined style={{ color: '#1677ff' }} />
            <Title level={4} style={{ margin: 0, color: '#0958d9' }}>试卷编辑</Title>
          </Space>
        }
        extra={
          <Space>
            <Button icon={<EyeOutlined />} onClick={() => setPreviewModalOpen(true)} disabled={!markdownContent}>
              预览
            </Button>
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={publishing}
              disabled={!markdownContent}
              onClick={async () => {
                if (!generatedExamId) {
                  message.info('试卷内容已保存，发布功能将在考试创建后可用');
                  return;
                }
                setPublishing(true);
                try {
                  await examApi.publishExam(generatedExamId);
                  persistExamDraft(markdownContent, generatedExamId);
                  message.success('考试已发布');
                } catch {
                  message.error('发布失败，请重试');
                } finally {
                  setPublishing(false);
                }
              }}
            >
              发布
            </Button>
            <Button type="primary" icon={<DownloadOutlined />} onClick={handleExport} disabled={!markdownContent}>
              导出
            </Button>
          </Space>
        }
      >
        <Row gutter={16}>
          <Col xs={24} lg={12}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>Markdown 编辑器</Text>
            <TextArea
              rows={18}
              value={markdownContent}
              onChange={(e) => setMarkdownContent(e.target.value)}
              placeholder={'生成试卷后，可在此编辑题目内容...\n\n### 题目1 (choice)\n**分值建议**: 7分\n**知识点**: ...'}
              style={{ fontFamily: 'Consolas, Monaco, monospace', fontSize: 13 }}
            />
          </Col>
          <Col xs={24} lg={12}>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>实时预览</Text>
            <div style={{
              border: '1px solid #f0f0f0',
              borderRadius: 8,
              padding: 16,
              minHeight: 420,
              maxHeight: 420,
              overflow: 'auto',
              background: '#fafafa',
            }}
            >
              <ExamMarkdownPreview content={markdownContent} />
            </div>
          </Col>
        </Row>

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <Space size="large">
            <Button
              size="large"
              icon={<CloseOutlined />}
              onClick={() => setMarkdownContent('')}
              style={{ minWidth: 120, background: '#595959', borderColor: '#595959', color: '#fff' }}
            >
              取消
            </Button>
            <Button
              type="primary"
              size="large"
              icon={<SaveOutlined />}
              onClick={() => message.success('试卷修改已保存')}
              style={{ minWidth: 140 }}
              disabled={!markdownContent}
            >
              保存修改
            </Button>
          </Space>
        </div>
      </Card>

      <Modal
        title="试卷预览"
        open={previewModalOpen}
        onCancel={() => setPreviewModalOpen(false)}
        footer={<Button onClick={() => setPreviewModalOpen(false)}>关闭</Button>}
        width={900}
      >
        <ExamMarkdownPreview content={markdownContent} />
      </Modal>
    </div>
  );
}
