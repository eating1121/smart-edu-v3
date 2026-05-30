import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table, Button, Select, Space, Tag, Typography, message,
  Modal, Tooltip,
} from 'antd';
import {
  RobotOutlined, ReloadOutlined, EditOutlined, EyeOutlined,
  UndoOutlined, FormOutlined, SendOutlined,
} from '@ant-design/icons';
import EmptyState from '../../components/common/EmptyState';
import GradingModal from '../../components/grading/GradingModal';
import examApi from '../../api/examApi';
import courseApi from '../../api/courseApi';
import { formatDate } from '../../utils/date';
import './Grading.css';

const { Text } = Typography;
const { Option } = Select;

function getStatusDisplay(record) {
  const status = record.gradingStatus || record.status;
  if (status === 'GRADED') {
    if (record.gradedBy === 'MANUAL' || record.manualGraded) {
      return { text: '人工已批改', className: 'status-manual' };
    }
    return { text: 'AI已批改', className: 'status-ai' };
  }
  if (status === 'PENDING_REVIEW' || status === 'SUBMITTED' || status === 'UNGRADED') {
    return { text: '待批改', className: 'status-pending' };
  }
  if (status === 'GRADING') {
    return { text: '批改中', className: 'status-pending' };
  }
  const map = { PARTIAL: '部分批改' };
  return { text: map[status] || status || '待批改', className: 'status-default' };
}

export default function TeacherGrading() {
  const [exams, setExams] = useState([]);
  const [allSubmissions, setAllSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aiGrading, setAiGrading] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);

  const [filterStudent, setFilterStudent] = useState(null);
  const [filterExam, setFilterExam] = useState(null);
  const [filterStatus, setFilterStatus] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [selectedExam, setSelectedExam] = useState(null);
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  const [myCourses, setMyCourses] = useState([]);

  const fetchMyCoursesAndExams = useCallback(async () => {
    const coursesRes = await courseApi.getMyCourses({ page: 1, size: 100 });
    const courseList = coursesRes?.data?.content || coursesRes?.data || [];
    const courses = Array.isArray(courseList) ? courseList : [];
    setMyCourses(courses);

    if (courses.length === 0) {
      return [];
    }

    const examGroups = await Promise.all(
      courses.map(async (course) => {
        try {
          const res = await examApi.getExams({ courseId: course.id, page: 1, size: 100 });
          const data = res?.data?.content || res?.data || res || [];
          const list = Array.isArray(data) ? data : [];
          return list.map((exam) => ({
            ...exam,
            courseId: course.id,
            course: exam.course || { id: course.id, name: course.name },
            courseName: course.name,
          }));
        } catch {
          return [];
        }
      }),
    );

    const courseIdSet = new Set(courses.map((c) => c.id));
    return examGroups.flat().filter((exam) => courseIdSet.has(exam.courseId));
  }, []);

  const fetchAllSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const examList = await fetchMyCoursesAndExams();
      setExams(examList);

      if (examList.length === 0) {
        setAllSubmissions([]);
        return;
      }

      const merged = [];
      await Promise.all(
        examList.map(async (exam) => {
          try {
            const res = await examApi.getSubmissions(exam.id, { page: 1, size: 100 });
            const data = res?.data?.content || res?.data || res || [];
            const list = Array.isArray(data) ? data : [];
            list.forEach((item) => {
              merged.push({
                ...item,
                examId: exam.id,
                examTitle: exam.title || exam.name,
                examName: exam.title || exam.name,
                courseName: exam.course?.name || exam.courseName,
                rowKey: `${exam.id}-${item.id || item.studentId || item.userId}`,
              });
            });
          } catch {
            // skip exams without submissions
          }
        }),
      );

      merged.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
      setAllSubmissions(merged);
    } catch (err) {
      message.error(err.message || '获取待批改试卷失败');
      setAllSubmissions([]);
    } finally {
      setLoading(false);
    }
  }, [fetchMyCoursesAndExams]);

  useEffect(() => {
    fetchAllSubmissions();
  }, [fetchAllSubmissions]);

  const studentOptions = useMemo(() => {
    const map = new Map();
    allSubmissions.forEach((s) => {
      const id = s.studentId || s.userId;
      const name = s.studentName || s.userName;
      if (id && name) map.set(id, name);
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [allSubmissions]);

  const examOptions = useMemo(() => {
    const map = new Map();
    allSubmissions.forEach((s) => {
      if (s.examId && s.examTitle) map.set(s.examId, s.examTitle);
    });
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [allSubmissions]);

  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter((item) => {
      if (filterStudent && (item.studentId || item.userId) !== filterStudent) return false;
      if (filterExam && item.examId !== filterExam) return false;
      if (filterStatus) {
        const { text } = getStatusDisplay(item);
        if (filterStatus === 'manual' && text !== '人工已批改') return false;
        if (filterStatus === 'ai' && text !== 'AI已批改') return false;
        if (filterStatus === 'pending' && text !== '待批改' && text !== '批改中') return false;
      }
      return true;
    });
  }, [allSubmissions, filterStudent, filterExam, filterStatus]);

  const resetFilters = () => {
    setFilterStudent(null);
    setFilterExam(null);
    setFilterStatus(null);
  };

  const openGradeModal = (record, readonly = false) => {
    const exam = exams.find((e) => e.id === record.examId) || { id: record.examId, title: record.examTitle };
    setSelectedExam(exam);
    setSelectedSubmission(record);
    setReadOnly(readonly);
    setModalOpen(true);
  };

  const handleAIGrading = async (examId) => {
    const targetExamId = examId || filterExam || selectedRowKeys[0]?.split('-')[0];
    if (!targetExamId) {
      message.warning('请先选择考试或勾选待批改记录');
      return;
    }
    setAiGrading(true);
    try {
      await examApi.triggerAIGrading(Number(targetExamId));
      message.success('DeepSeek 智能评分任务已提交');
      const pollInterval = setInterval(async () => {
        try {
          await fetchAllSubmissions();
        } catch {
          clearInterval(pollInterval);
          setAiGrading(false);
        }
      }, 3000);
      setTimeout(() => {
        clearInterval(pollInterval);
        setAiGrading(false);
      }, 15000);
    } catch (err) {
      message.error(err.message || 'AI 批改触发失败');
      setAiGrading(false);
    }
  };

  const handlePublishGrades = async () => {
    const examIds = filterExam
      ? [filterExam]
      : [...new Set(selectedRowKeys.map((k) => Number(k.split('-')[0])))];
    if (!examIds.length) {
      message.warning('请先筛选考试或勾选要发布的记录');
      return;
    }
    try {
      await Promise.all(examIds.map((id) => examApi.publishExam(id)));
      message.success('成绩已发布');
      fetchAllSubmissions();
    } catch (err) {
      message.error(err.message || '发布成绩失败');
    }
  };

  const handleResetRow = (record) => {
    Modal.confirm({
      title: '重置批改',
      content: '确定重置该试卷的批改状态吗？',
      onOk: async () => {
        message.info('已请求重置，请重新批改该试卷');
        openGradeModal(record, false);
      },
    });
  };

  const columns = [
    {
      title: '学生姓名',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 120,
      render: (text, record) => text || record.userName || '未知',
    },
    {
      title: '考试名称',
      dataIndex: 'examTitle',
      key: 'examTitle',
      ellipsis: true,
    },
    {
      title: '提交时间',
      dataIndex: 'submittedAt',
      key: 'submittedAt',
      width: 150,
      render: (val) => formatDate(val, 'YYYY/M/D HH:mm'),
    },
    {
      title: 'AI评分',
      dataIndex: 'aiScore',
      key: 'aiScore',
      width: 80,
      align: 'center',
      render: (val, record) => {
        const score = val ?? record.aiTotalScore;
        return score != null ? score : '-';
      },
    },
    {
      title: '人工评分',
      dataIndex: 'manualScore',
      key: 'manualScore',
      width: 90,
      align: 'center',
      render: (val, record) => {
        const score = val ?? record.manualScore;
        if (score == null) return '-';
        return <Text strong>{score}</Text>;
      },
    },
    {
      title: '批改状态',
      key: 'gradingStatus',
      width: 110,
      render: (_, record) => {
        const { text, className } = getStatusDisplay(record);
        return <span className={className}>{text}</span>;
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="批改">
            <Button
              type="default"
              size="small"
              icon={<EditOutlined />}
              className="action-btn-grade"
              onClick={() => openGradeModal(record, false)}
            />
          </Tooltip>
          <Tooltip title="查看">
            <Button
              type="default"
              size="small"
              icon={<EyeOutlined />}
              className="action-btn-view"
              onClick={() => openGradeModal(record, true)}
            />
          </Tooltip>
          <Tooltip title="AI评分">
            <Button
              type="default"
              size="small"
              icon={<RobotOutlined />}
              className="action-btn-ai"
              loading={aiGrading}
              onClick={() => handleAIGrading(record.examId)}
            />
          </Tooltip>
          <Tooltip title="重置">
            <Button
              type="default"
              size="small"
              icon={<UndoOutlined />}
              className="action-btn-reset"
              onClick={() => handleResetRow(record)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys,
  };

  return (
    <div className="grading-page">
      <div className="page-header">
        <h1 className="page-title">成绩批改</h1>
        <div className="header-actions">
          <Button
            className="btn-refresh"
            type="primary"
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={fetchAllSubmissions}
          >
            刷新
          </Button>
          <Button
            className="btn-ai-grade"
            type="primary"
            icon={<RobotOutlined />}
            loading={aiGrading}
            onClick={() => handleAIGrading()}
          >
            DeepSeek智能评分
          </Button>
          <Button
            className="btn-publish"
            type="primary"
            icon={<SendOutlined />}
            onClick={handlePublishGrades}
          >
            发布成绩
          </Button>
        </div>
      </div>

      <div className="panel-card">
        <div className="panel-head">
          <div className="panel-title">
            <FormOutlined className="panel-title-icon" />
            待批改试卷
          </div>
          <div className="filter-bar">
            <Select
              placeholder="所有学生"
              allowClear
              style={{ width: 130 }}
              value={filterStudent}
              onChange={setFilterStudent}
            >
              {studentOptions.map((s) => (
                <Option key={s.id} value={s.id}>{s.name}</Option>
              ))}
            </Select>
            <Select
              placeholder="所有考试"
              allowClear
              style={{ width: 160 }}
              value={filterExam}
              onChange={setFilterExam}
            >
              {examOptions.map((e) => (
                <Option key={e.id} value={e.id}>{e.title}</Option>
              ))}
            </Select>
            <Select
              placeholder="所有状态"
              allowClear
              style={{ width: 130 }}
              value={filterStatus}
              onChange={setFilterStatus}
            >
              <Option value="pending">待批改</Option>
              <Option value="ai">AI已批改</Option>
              <Option value="manual">人工已批改</Option>
            </Select>
            <Button
              className="btn-reset-filter"
              icon={<UndoOutlined />}
              onClick={resetFilters}
            >
              重置
            </Button>
          </div>
        </div>
        <div className="panel-body">
          {filteredSubmissions.length === 0 && !loading ? (
            <EmptyState description={myCourses.length === 0 ? '请先在「我的课程」中创建课程' : '暂无待批改试卷'} />
          ) : (
            <Table
              dataSource={filteredSubmissions}
              columns={columns}
              rowKey="rowKey"
              loading={loading}
              rowSelection={rowSelection}
              pagination={{
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 份`,
                defaultPageSize: 10,
              }}
              scroll={{ x: 900 }}
              size="middle"
            />
          )}
        </div>
      </div>

      <div className="page-footer">
        © 2025 智囊 SmartEdu - 教学实训智能体软件 | 基于 DeepSeek 大模型
      </div>

      <GradingModal
        open={modalOpen}
        readOnly={readOnly}
        record={selectedSubmission}
        exam={selectedExam}
        onClose={() => setModalOpen(false)}
        onSaved={fetchAllSubmissions}
      />
    </div>
  );
}
