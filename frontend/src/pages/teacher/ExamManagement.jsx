import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Table, Tag, Space, Typography, Button, Select, Modal, message, Spin,
} from 'antd';
import {
  FormOutlined, HistoryOutlined, ReloadOutlined, EyeOutlined,
  SendOutlined, PlusOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import ExamMarkdownPreview from '../../components/exam/ExamMarkdownPreview';
import examApi from '../../api/examApi';
import courseApi from '../../api/courseApi';
import { loadGeneratedExamDrafts } from '../../utils/generatedExamStorage';
import { formatDate } from '../../utils/date';
import './ExamManagement.css';

const { Text } = Typography;
const { Option } = Select;

const STATUS_MAP = {
  DRAFT: { color: 'default', text: '草稿' },
  PUBLISHED: { color: 'success', text: '已发布' },
  GRADED: { color: 'processing', text: '已批改' },
  CLOSED: { color: 'warning', text: '已结束' },
};

function parseQuestionOptions(raw) {
  if (!raw) return [];
  try {
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(obj)) {
      return obj.map((item, idx) => {
        if (typeof item === 'string') return `${String.fromCharCode(65 + idx)}. ${item}`;
        const key = item.key || String.fromCharCode(65 + idx);
        return `${key}. ${item.label || item.value || ''}`;
      });
    }
    return Object.entries(obj).map(([key, label]) => `${key}. ${label}`);
  } catch {
    return [];
  }
}

function examQuestionsToMarkdown(exam) {
  const questions = exam?.questions || [];
  if (!questions.length) return '';
  return questions.map((q, i) => {
    const type = (q.type || 'choice').toLowerCase();
    const options = parseQuestionOptions(q.options);
    const optionsBlock = options.length ? `\n\n${options.join('\n')}` : '';
    return `### 题目${i + 1} (${type})
**分值建议**: ${q.score}分

${q.content || ''}${optionsBlock}

**正确答案**: ${q.correctAnswer || '—'}`;
  }).join('\n\n');
}

export default function ExamManagement() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [courseFilter, setCourseFilter] = useState('all');
  const [exams, setExams] = useState([]);
  const [localDrafts, setLocalDrafts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewMarkdown, setPreviewMarkdown] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [publishingId, setPublishingId] = useState(null);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const data = res?.data?.content || res?.data || res || [];
      setCourses(Array.isArray(data) ? data : []);
    } catch {
      setCourses([]);
    }
  }, []);

  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      const params = { mine: true, page: 1, size: 100 };
      if (courseFilter !== 'all') params.courseId = courseFilter;
      const res = await examApi.getExams(params);
      const data = res?.data?.content || res?.data || res || [];
      setExams(Array.isArray(data) ? data : []);
      setLocalDrafts(loadGeneratedExamDrafts());
    } catch (err) {
      message.error(err.message || '加载测评列表失败');
      setExams([]);
    } finally {
      setLoading(false);
    }
  }, [courseFilter]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  const tableData = useMemo(() => {
    const examIds = new Set(exams.map((e) => e.id));
    const fromApi = exams.map((exam) => ({
      key: `exam-${exam.id}`,
      id: exam.id,
      name: exam.title,
      courseName: exam.course?.name || '—',
      courseId: exam.courseId,
      status: exam.status,
      totalScore: exam.totalScore,
      createdAt: exam.createdAt,
      source: 'api',
    }));

    const fromLocal = localDrafts
      .filter((d) => !d.examId || !examIds.has(d.examId))
      .filter((d) => courseFilter === 'all' || Number(d.courseId) === Number(courseFilter))
      .map((d) => ({
        key: d.localId,
        id: d.examId,
        localId: d.localId,
        name: d.examName,
        courseName: d.courseName || '—',
        courseId: d.courseId,
        status: 'DRAFT',
        totalScore: d.totalScore,
        createdAt: d.createdAt,
        source: 'local',
        markdown: d.markdown,
      }));

    return [...fromLocal, ...fromApi].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );
  }, [exams, localDrafts, courseFilter]);

  async function handlePreview(record) {
    setPreviewOpen(true);
    setPreviewTitle(record.name);
    setPreviewLoading(true);
    setPreviewMarkdown('');

    try {
      if (record.source === 'local' && record.markdown) {
        setPreviewMarkdown(record.markdown);
        return;
      }
      if (record.id) {
        const detailRes = await examApi.getExam(record.id);
        const exam = detailRes?.data || detailRes;
        const md = examQuestionsToMarkdown(exam);
        setPreviewMarkdown(md || '该测评暂无题目内容');
        return;
      }
      setPreviewMarkdown('暂无预览内容');
    } catch (err) {
      message.error(err.message || '加载预览失败');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handlePublish(record) {
    if (!record.id) {
      message.info('本地草稿请先前往「生成测评」保存为考试后再发布');
      return;
    }
    setPublishingId(record.id);
    try {
      await examApi.publishExam(record.id);
      message.success('测评已发布');
      fetchExams();
    } catch (err) {
      message.error(err.message || '发布失败');
    } finally {
      setPublishingId(null);
    }
  }

  const columns = [
    {
      title: '测评名称',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true,
    },
    {
      title: '所属课程',
      dataIndex: 'courseName',
      key: 'courseName',
      width: 160,
      ellipsis: true,
    },
    {
      title: '总分',
      dataIndex: 'totalScore',
      key: 'totalScore',
      width: 80,
      render: (v) => (v != null ? `${v} 分` : '—'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status, record) => {
        if (record.source === 'local') {
          return <Tag color="blue">本地草稿</Tag>;
        }
        const info = STATUS_MAP[status] || { color: 'default', text: status || '未知' };
        return <Tag color={info.color}>{info.text}</Tag>;
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (t) => formatDate(t, 'YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      render: (_, record) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handlePreview(record)}
          >
            查看
          </Button>
          {record.source === 'api' && record.status === 'DRAFT' && (
            <Button
              type="link"
              size="small"
              icon={<SendOutlined />}
              loading={publishingId === record.id}
              onClick={() => handlePublish(record)}
            >
              发布
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="exam-mgmt-page">
      <PageHeader
        title="测评管理"
        subtitle="查看、编辑与发布已生成的测评试卷"
      />

      <Card className="intro-card">
        {tableData.length === 0 && !loading ? (
          <EmptyState
            description="暂无测评记录，请先在「生成测评」中创建试卷"
            actionText="去生成测评"
            onAction={() => navigate('/teacher/exams')}
          />
        ) : (
          <div style={{ padding: '8px 0' }}>
            <Text type="secondary">
              您可以在下方查看以往生成的测评卷，支持按课程筛选、预览题目与发布草稿。
            </Text>
          </div>
        )}
      </Card>

      <Card className="history-card">
        <div className="history-card-head">
          <h3 className="history-title">
            <HistoryOutlined className="history-title-icon" />
            以往生成的测评卷
          </h3>
          <div className="history-toolbar">
            <Select
              value={courseFilter}
              onChange={setCourseFilter}
              style={{ minWidth: 200 }}
              placeholder="筛选课程"
            >
              <Option value="all">全部课程</Option>
              {courses.map((c) => (
                <Option key={c.id} value={c.id}>{c.name}</Option>
              ))}
            </Select>
            <Button icon={<ReloadOutlined />} onClick={fetchExams} loading={loading}>
              刷新
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate('/teacher/exams')}
            >
              去生成测评
            </Button>
          </div>
        </div>

        <Spin spinning={loading}>
          <Table
            rowKey="key"
            columns={columns}
            dataSource={tableData}
            locale={{ emptyText: '暂无测评记录，请前往「生成测评」创建' }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (t) => `共 ${t} 份`,
            }}
          />
        </Spin>

        <div style={{ marginTop: 16 }}>
          <Space>
            <FormOutlined style={{ color: '#1677ff' }} />
            <Text type="secondary">
              列表包含数据库中的考试记录，以及在「生成测评」页保存的本地试卷草稿。
            </Text>
          </Space>
        </div>
      </Card>

      <Modal
        title={previewTitle || '试卷预览'}
        open={previewOpen}
        onCancel={() => setPreviewOpen(false)}
        footer={null}
        width={800}
        destroyOnClose
      >
        <div className="preview-modal-body">
          <Spin spinning={previewLoading}>
            {previewMarkdown ? (
              <ExamMarkdownPreview content={previewMarkdown} />
            ) : (
              !previewLoading && <Text type="secondary">暂无内容</Text>
            )}
          </Spin>
        </div>
      </Modal>
    </div>
  );
}
