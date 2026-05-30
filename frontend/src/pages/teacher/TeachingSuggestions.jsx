import React, { useState, useCallback } from 'react';
import { Select, Button, Spin, message } from 'antd';
import {
  BulbOutlined, EditOutlined, DownloadOutlined, HistoryOutlined,
  CopyOutlined, CheckCircleOutlined, RobotOutlined,
} from '@ant-design/icons';
import courseApi from '../../api/courseApi';
import aiApi from '../../api/aiApi';
import './TeachingSuggestions.css';

const { Option } = Select;

function getCourseCode(course) {
  return course?.subject || `C-${course?.id ?? ''}`;
}

function formatCourseLabel(course) {
  if (!course) return '';
  return `${course.name} (${getCourseCode(course)})`;
}

function normalizeReport(data) {
  if (!data) return null;
  if (data.sections?.length) return data;
  const suggestions = Array.isArray(data.suggestions)
    ? data.suggestions
    : [data.suggestion || data.content].filter(Boolean);
  if (!suggestions.length) return null;
  return {
    ...data,
    title: data.title || `${data.courseName || '课程'}教学改进建议报告`,
    sections: [{
      key: 'legacy',
      title: '教学改进建议',
      items: suggestions.map((text, i) => ({
        key: `item-${i}`,
        title: `建议 ${i + 1}`,
        bullets: [String(text)],
      })),
    }],
    reportMarkdown: suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n\n'),
  };
}

function ReportSection({ section }) {
  return (
    <section className="report-section">
      <h2 className="report-section-title">{section.title}</h2>
      {(section.items || []).map((item) => (
        <div key={item.key} className="report-block">
          <h3 className="report-block-title">{item.title}</h3>
          {(item.paragraphs || []).map((p) => (
            <p key={p} className="report-paragraph">{p}</p>
          ))}
          {(item.bullets || []).length > 0 && (
            <ul className="report-list">
              {item.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {(item.groups || []).map((group) => (
            <div key={group.label} className="report-group">
              <div className="report-group-label">{group.label}</div>
              <ul className="report-list">
                {(group.bullets || []).map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
          {item.diagram && (
            <pre className="report-diagram">{item.diagram}</pre>
          )}
          {item.highlight && (
            <div className="report-highlight">{item.highlight}</div>
          )}
        </div>
      ))}
    </section>
  );
}

export default function TeachingSuggestions() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);

  const loadSavedReport = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await aiApi.getTeachingSuggestion(id);
      const normalized = normalizeReport(res?.data || res);
      if (normalized?.sections?.length) {
        setReport(normalized);
      }
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    courseApi.getMyCourses({ page: 1, size: 100 }).then((res) => {
      const data = res?.data?.content || res?.data || res || [];
      const list = Array.isArray(data) ? data : [];
      setCourses(list);
      if (list[0]) {
        setCourseId(list[0].id);
        loadSavedReport(list[0].id);
      }
    }).catch(() => {});
  }, [loadSavedReport]);

  React.useEffect(() => {
    if (courseId) {
      setReport(null);
      loadSavedReport(courseId);
    }
  }, [courseId, loadSavedReport]);

  async function handleGenerate() {
    if (!courseId) {
      message.warning('请先选择课程');
      return;
    }
    setLoading(true);
    try {
      const res = await aiApi.generateTeachingSuggestion(courseId);
      const normalized = normalizeReport(res?.data || res);
      setReport(normalized);
      message.success('报告已自动保存');
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleMyReports() {
    if (!courseId) {
      message.warning('请先选择课程');
      return;
    }
    setLoading(true);
    try {
      const res = await aiApi.getTeachingSuggestion(courseId);
      const normalized = normalizeReport(res?.data || res);
      if (normalized?.sections?.length) {
        setReport(normalized);
        message.success('已加载历史报告');
      } else {
        message.info('暂无历史报告，请先点击 AI 生成建议');
      }
    } catch {
      message.info('暂无历史报告');
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    const text = report?.reportMarkdown || '';
    if (!text) {
      message.warning('暂无可复制内容');
      return;
    }
    navigator.clipboard.writeText(text).then(() => {
      message.success('报告已复制到剪贴板');
    }).catch(() => {
      message.error('复制失败，请手动选择文本复制');
    });
  }

  function handleExport() {
    if (!report?.reportMarkdown && !report?.sections?.length) {
      message.warning('请先生成教学改进建议');
      return;
    }
    const course = courses.find((c) => c.id === courseId);
    const content = report.reportMarkdown || buildFallbackMarkdown(report);
    const blob = new Blob(['\uFEFF', content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.title || `教学改进建议-${course?.name || courseId}`}.md`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('报告已下载到本地');
  }

  function buildFallbackMarkdown(data) {
    const lines = [data.title || '教学改进建议报告', ''];
    (data.sections || []).forEach((section) => {
      lines.push(section.title, '');
      (section.items || []).forEach((item) => {
        lines.push(item.title);
        (item.paragraphs || []).forEach((p) => lines.push(p));
        (item.bullets || []).forEach((b) => lines.push(`- ${b}`));
        lines.push('');
      });
    });
    return lines.join('\n');
  }

  const hasReport = Boolean(report?.sections?.length);

  return (
    <div className="suggestions-page">
      <div className="page-header">
        <h1 className="page-title">教学改进建议</h1>
        <div className="header-actions">
          <Button
            type="primary"
            className="btn-ai"
            icon={<EditOutlined />}
            loading={loading}
            onClick={handleGenerate}
          >
            AI 生成建议
          </Button>
          <Button
            className="btn-export"
            icon={<DownloadOutlined />}
            onClick={handleExport}
          >
            导出报告
          </Button>
          <Button
            className="btn-reports"
            icon={<HistoryOutlined />}
            onClick={handleMyReports}
          >
            我的报告
          </Button>
        </div>
      </div>

      <div className="main-panel">
        <div className="panel-head">
          <div className="panel-title">
            <BulbOutlined className="panel-title-icon" />
            智能教学改进建议
          </div>
        </div>

        <div className="panel-body">
          <div className="course-select-row">
            <span className="course-select-label">选择课程：</span>
            <Select
              className="course-select"
              value={courseId}
              onChange={setCourseId}
              placeholder="请选择课程"
            >
              {courses.map((c) => (
                <Option key={c.id} value={c.id}>
                  {formatCourseLabel(c)}
                </Option>
              ))}
            </Select>
          </div>

          <div className={`content-area${hasReport ? ' has-report' : ''}`}>
            {loading ? (
              <div className="loading-wrap">
                <Spin size="large" tip="AI 正在分析学情数据并生成报告..." />
              </div>
            ) : !hasReport ? (
              <div className="empty-state">
                <BulbOutlined className="empty-icon" />
                <p className="empty-text">
                  点击&ldquo;AI 生成建议&rdquo;获取个性化教学改进建议
                </p>
              </div>
            ) : (
              <div className="report-container">
                <div className="report-status-bar">
                  <span className="report-status-left">
                    <RobotOutlined />
                    已从 AI 获取分析报告
                    <span className="report-status-course">{report.courseName}</span>
                  </span>
                  <Button
                    type="link"
                    icon={<CopyOutlined />}
                    className="btn-copy"
                    onClick={handleCopy}
                  >
                    复制
                  </Button>
                </div>

                <div className="report-document">
                  <h1 className="report-main-title">{report.title}</h1>
                  {report.stats?.participantCount > 0 && (
                    <div className="report-meta">
                      <span>平均分 {report.stats.avgScore}</span>
                      <span>及格率 {report.stats.passRate}%</span>
                      <span>优秀率 {report.stats.excellenceRate}%</span>
                      <span>{report.stats.examCount} 场考试 · {report.stats.participantCount} 份答卷</span>
                    </div>
                  )}
                  {(report.sections || []).map((section) => (
                    <ReportSection key={section.key} section={section} />
                  ))}
                  <div className="report-footer-note">
                    <CheckCircleOutlined />
                    本报告基于成绩批改与成绩分析数据自动生成，已于本地保存
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="page-footer">
        <div className="page-footer-tag">学情分析板块</div>
        <div>© 2025 智囊 SmartEdu - 教学实训智能体软件 | 基于 DeepSeek 大模型</div>
      </div>
    </div>
  );
}
