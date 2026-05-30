import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Select, Button, Table, Typography, Spin, message,
} from 'antd';
import {
  PieChartOutlined, StarOutlined, WarningOutlined, DownloadOutlined,
  LineChartOutlined, RiseOutlined, FallOutlined, DotChartOutlined,
} from '@ant-design/icons';
import EmptyState from '../../components/common/EmptyState';
import BarChart from '../../components/charts/BarChart';
import PieChart from '../../components/charts/PieChart';
import RadarChart from '../../components/charts/RadarChart';
import courseApi from '../../api/courseApi';
import examApi from '../../api/examApi';
import './LearningAnalytics.css';

const { Text } = Typography;
const { Option } = Select;

const TYPE_LABELS = {
  CHOICE: '选择题',
  JUDGE: '判断题',
  FILL_BLANK: '填空题',
  ESSAY: '解答题',
  SUBJECTIVE: '解答题',
  MULTIPLE_CHOICE: '多选题',
};

function formatStat(value, suffix = '') {
  if (value == null || value === '' || Number.isNaN(Number(value))) return '--';
  return `${value}${suffix}`;
}

function formatPassRate(rate) {
  if (rate == null || rate === '') return '--%';
  const num = Number(rate);
  if (Number.isNaN(num)) return '--%';
  const pct = num <= 1 ? num * 100 : num;
  return `${Math.round(pct * 10) / 10}%`;
}

function normalizeScoreDistribution(dist) {
  if (!dist) return { pie: [], bar: { labels: [], values: [] } };
  if (Array.isArray(dist)) {
    const pie = dist.map((d) => ({
      name: d.range || d.label,
      value: d.count || d.value || 0,
    }));
    return {
      pie,
      bar: {
        labels: pie.map((p) => p.name),
        values: pie.map((p) => p.value),
      },
    };
  }
  if (typeof dist === 'object') {
    const pie = Object.entries(dist).map(([key, val]) => ({
      name: key,
      value: typeof val === 'object' ? (val.count || 0) : Number(val) || 0,
    }));
    return {
      pie,
      bar: {
        labels: pie.map((p) => p.name),
        values: pie.map((p) => p.value),
      },
    };
  }
  return { pie: [], bar: { labels: [], values: [] } };
}

function formatCommonErrors(record) {
  if (record.commonErrors) return record.commonErrors;
  if (record.typicalError) return record.typicalError;
  if (Array.isArray(record.typicalErrors)) {
    return record.typicalErrors
      .map((e) => `${e.answer || e.label}(${e.count || e.percentage || 0}人)`)
      .join('；');
  }
  return record.wrongAnswer || '-';
}

export default function TeacherLearningAnalytics() {
  const location = useLocation();
  const [courses, setCourses] = useState([]);
  const [examOptions, setExamOptions] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedExam, setSelectedExam] = useState(null);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [courseAnalysis, setCourseAnalysis] = useState(null);
  const [examAnalysis, setExamAnalysis] = useState(null);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const data = res?.data?.content || res?.data || res || [];
      const list = Array.isArray(data) ? data : [];
      setCourses(list);
      const presetCourse = location.state?.courseId;
      if (presetCourse) {
        setSelectedCourse(presetCourse);
      } else if (list.length > 0 && !selectedCourse) {
        setSelectedCourse(list[0].id);
      }
    } catch {
      // silently fail
    }
  }, [location.state?.courseId, selectedCourse]);

  const fetchExamOptions = useCallback(async () => {
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const courseList = res?.data?.content || res?.data || res || [];
      const courses = Array.isArray(courseList) ? courseList : [];
      if (courses.length === 0) {
        setExamOptions([]);
        return;
      }
      const groups = await Promise.all(
        courses.map(async (course) => {
          try {
            const examRes = await examApi.getExams({ courseId: course.id, page: 1, size: 100 });
            const data = examRes?.data?.content || examRes?.data || examRes || [];
            const list = Array.isArray(data) ? data : [];
            return list.map((exam) => ({
              ...exam,
              courseId: course.id,
              course: exam.course || { id: course.id, name: course.name },
            }));
          } catch {
            return [];
          }
        }),
      );
      const courseIdSet = new Set(courses.map((c) => c.id));
      setExamOptions(groups.flat().filter((e) => courseIdSet.has(e.courseId)));
    } catch {
      setExamOptions([]);
    }
  }, []);

  const fetchCourseAnalysis = useCallback(async (courseId) => {
    if (!courseId) return;
    setLoading(true);
    try {
      const res = await examApi.getCourseExamAnalysis(courseId);
      setCourseAnalysis(res?.data || res);
      const list = res?.data?.students || res?.students;
      if (Array.isArray(list)) {
        setStudents(list);
      }
    } catch (err) {
      message.error(err.message || '获取课程分析失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchExamAnalysis = useCallback(async (examId, studentId = null) => {
    if (!examId) return;
    try {
      const params = studentId ? { studentId } : {};
      const res = await examApi.getExamAnalysis(examId, params);
      setExamAnalysis(res?.data || res);
      const list = res?.data?.students || res?.students;
      if (Array.isArray(list) && list.length > 0) {
        setStudents(list);
      }
    } catch (err) {
      message.error(err.message || '获取考试分析失败');
    }
  }, []);

  useEffect(() => {
    fetchCourses();
    fetchExamOptions();
  }, [fetchCourses, fetchExamOptions]);

  useEffect(() => {
    if (selectedCourse) {
      fetchCourseAnalysis(selectedCourse);
    }
  }, [selectedCourse, fetchCourseAnalysis]);

  useEffect(() => {
    if (selectedExam) {
      fetchExamAnalysis(selectedExam, selectedStudent);
    }
  }, [selectedExam, selectedStudent, fetchExamAnalysis]);

  const refreshAnalysis = useCallback(() => {
    if (selectedCourse) fetchCourseAnalysis(selectedCourse);
    if (selectedExam) fetchExamAnalysis(selectedExam, selectedStudent);
  }, [selectedCourse, selectedExam, selectedStudent, fetchCourseAnalysis, fetchExamAnalysis]);

  useEffect(() => {
    if (!location.pathname.includes('/teacher/analytics')) return;
    refreshAnalysis();
  }, [location.pathname, refreshAnalysis]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshAnalysis();
    };
    window.addEventListener('focus', refreshAnalysis);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refreshAnalysis);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshAnalysis]);

  const handleExamSelect = (examId) => {
    setSelectedExam(examId || null);
    if (!examId) {
      setSelectedStudent(null);
      setExamAnalysis(null);
      return;
    }
    setSelectedStudent(null);
    setExamAnalysis(null);
    const exam = examOptions.find((e) => e.id === examId);
    if (exam?.courseId && exam.courseId !== selectedCourse) {
      setSelectedCourse(exam.courseId);
    }
  };

  const activeOverview = useMemo(() => {
    if (selectedExam) {
      return examAnalysis?.overview || examAnalysis?.overallStats || {};
    }
    return courseAnalysis?.overview || courseAnalysis?.overallStats || {};
  }, [selectedExam, examAnalysis, courseAnalysis]);

  const scoreDistribution = selectedExam
    ? (examAnalysis?.scoreDistribution || [])
    : (courseAnalysis?.scoreDistribution || []);
  const errorRateData = selectedExam
    ? (examAnalysis?.errorRateData || examAnalysis?.errorRateAnalysis || [])
    : (courseAnalysis?.errorRateData || courseAnalysis?.errorRateAnalysis || []);
  const capabilityRadar = selectedExam
    ? (examAnalysis?.capabilityRadar || examAnalysis?.abilityRadar || [])
    : (courseAnalysis?.capabilityRadar || courseAnalysis?.abilityRadar || []);

  const distChart = normalizeScoreDistribution(scoreDistribution);
  const hasDistData = distChart.pie.some((d) => d.value > 0);

  const radarSource = useMemo(() => {
    if (Array.isArray(capabilityRadar?.dimensions)) {
      return capabilityRadar.dimensions.map((name, i) => ({
        name,
        score: capabilityRadar.scores?.[i] ?? 0,
        max: 100,
      }));
    }
    if (Array.isArray(capabilityRadar)) return capabilityRadar;
    return [];
  }, [capabilityRadar]);

  const radarIndicators = radarSource.map((d) => ({
    name: d.name || d.label,
    max: d.max || 100,
  }));
  const radarData = radarIndicators.length > 0
    ? [{ name: selectedStudent ? '该学生' : '班级平均', value: radarSource.map((d) => d.score || d.value || 0) }]
    : [];

  const errorColumns = [
    {
      title: '题目编号',
      key: 'index',
      width: 100,
      render: (_, record, index) => record.questionNumber || record.index || index + 1,
    },
    {
      title: '题目类型',
      dataIndex: 'type',
      key: 'type',
      width: 110,
      render: (val, record) => TYPE_LABELS[val] || record.typeLabel || val || '-',
    },
    {
      title: '知识点',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true,
      render: (val, record) => record.knowledgePoint || record.content || val || '-',
    },
    {
      title: '错误率',
      dataIndex: 'errorRate',
      key: 'errorRate',
      width: 140,
      render: (val, record) => {
        let pct = typeof val === 'number' ? val : parseFloat(val);
        if (Number.isNaN(pct) && record.correctRate != null) {
          pct = (1 - Number(record.correctRate)) * 100;
        }
        if (Number.isNaN(pct)) pct = 0;
        if (pct <= 1) pct *= 100;
        const color = pct > 70 ? '#ff4d4f' : pct > 40 ? '#faad14' : '#52c41a';
        return (
          <span>
            <span className="error-rate-bar">
              <span
                className="error-rate-fill"
                style={{ width: `${Math.min(pct, 100)}%`, background: color }}
              />
            </span>
            <Text style={{ color, fontWeight: 600 }}>{pct.toFixed(1)}%</Text>
          </span>
        );
      },
    },
    {
      title: '常见错误',
      key: 'commonErrors',
      ellipsis: true,
      render: (_, record) => formatCommonErrors(record),
    },
  ];

  const handleExport = () => {
    if (!selectedExam) {
      message.warning('请先选择考试');
      return;
    }
    const exam = examOptions.find((e) => e.id === selectedExam);
    const payload = {
      examId: selectedExam,
      examTitle: exam?.title || exam?.name,
      overview: activeOverview,
      scoreDistribution,
      errorRateData,
      capabilityRadar,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `成绩分析报告-${exam?.title || selectedExam}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('报告已导出');
  };

  const distEmptyText = selectedExam
    ? '暂无成绩分布数据'
    : '选择考试后显示成绩分布图表';
  const radarEmptyText = selectedExam
    ? '暂无能力维度数据'
    : '请先选择考试';
  const errorEmptyText = selectedExam
    ? '暂无错误率分析数据'
    : '选择考试后显示错误率分析';

  return (
    <div className="analytics-page">
      <div className="page-header">
        <h1 className="page-title">成绩分析</h1>
        <div className="header-actions">
          <Select
            className="exam-select"
            placeholder="选择考试"
            allowClear
            value={selectedExam}
            onChange={handleExamSelect}
            style={{ minWidth: 220 }}
          >
            {examOptions.map((e) => (
              <Option key={e.id} value={e.id}>
                {e.title || e.name}
              </Option>
            ))}
          </Select>
          <Button
            className="btn-export"
            icon={<DownloadOutlined />}
            onClick={handleExport}
          >
            导出报告
          </Button>
        </div>
      </div>

      <Spin spinning={loading}>
        <div className="stat-cards">
          <div className="stat-card">
            <div className="stat-card-body">
              <div className="stat-card-label">平均分</div>
              <div className="stat-card-value">
                {formatStat(activeOverview.avgScore ?? activeOverview.averageScore)}
              </div>
            </div>
            <div className="stat-card-icon stat-icon-blue">
              <LineChartOutlined />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card-body">
              <div className="stat-card-label">最高分</div>
              <div className="stat-card-value">
                {formatStat(activeOverview.maxScore)}
              </div>
            </div>
            <div className="stat-card-icon stat-icon-green">
              <RiseOutlined />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card-body">
              <div className="stat-card-label">及格率</div>
              <div className="stat-card-value">
                {formatPassRate(activeOverview.passRate)}
              </div>
            </div>
            <div className="stat-card-icon stat-icon-purple">
              <DotChartOutlined />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card-body">
              <div className="stat-card-label">标准差</div>
              <div className="stat-card-value">
                {formatStat(activeOverview.stdDeviation ?? activeOverview.standardDeviation)}
              </div>
            </div>
            <div className="stat-card-icon stat-icon-cyan">
              <FallOutlined />
            </div>
          </div>
        </div>

        <div className="chart-row">
          <div className="panel-card">
            <div className="panel-head">
              <div className="panel-title">
                <PieChartOutlined className="panel-title-icon" />
                成绩分布统计
              </div>
            </div>
            <div className={`panel-body${hasDistData ? ' panel-body-chart' : ''}`}>
              {!selectedExam ? (
                <div className="panel-empty">{distEmptyText}</div>
              ) : !hasDistData ? (
                <EmptyState description={distEmptyText} />
              ) : distChart.pie.length <= 6 ? (
                <PieChart data={distChart.pie} height={280} showLegend />
              ) : (
                <BarChart
                  xAxisData={distChart.bar.labels}
                  seriesData={distChart.bar.values}
                  height={280}
                />
              )}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head">
              <div className="panel-title">
                <StarOutlined className="panel-title-icon panel-title-icon-radar" />
                能力维度雷达图
              </div>
              <Select
                className="student-select"
                placeholder="选择学生"
                allowClear
                disabled={!selectedExam}
                value={selectedStudent}
                onChange={setSelectedStudent}
                style={{ width: 140 }}
              >
                {students.map((s) => (
                  <Option key={s.id || s.studentId} value={s.id || s.studentId}>
                    {s.name || s.studentName || s.username}
                  </Option>
                ))}
              </Select>
            </div>
            <div className={`panel-body${radarIndicators.length > 0 ? ' panel-body-chart' : ''}`}>
              {!selectedExam ? (
                <div className="panel-empty">{radarEmptyText}</div>
              ) : radarIndicators.length === 0 ? (
                <EmptyState description={radarEmptyText} />
              ) : (
                <RadarChart indicators={radarIndicators} data={radarData} height={300} />
              )}
            </div>
          </div>
        </div>

        <div className="panel-card error-panel">
          <div className="panel-head">
            <div className="panel-title">
              <WarningOutlined className="panel-title-icon panel-title-icon-error" />
              错误率分析
            </div>
          </div>
          <div className="panel-body">
            {!selectedExam ? (
              <div className="panel-empty" style={{ width: '100%' }}>{errorEmptyText}</div>
            ) : errorRateData.length === 0 ? (
              <div style={{ width: '100%', padding: '40px 20px' }}>
                <EmptyState description={errorEmptyText} />
              </div>
            ) : (
              <Table
                dataSource={errorRateData}
                columns={errorColumns}
                rowKey={(r, i) => r.id || r.questionId || r.name || i}
                pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (t) => `共 ${t} 题` }}
                size="middle"
              />
            )}
          </div>
        </div>
      </Spin>

      <div className="page-footer">
        <div className="page-footer-tag">学情分析板块</div>
        <div>© 2025 智囊 SmartEdu - 教学实训智能体软件 | 基于 DeepSeek 大模型</div>
      </div>
    </div>
  );
}
