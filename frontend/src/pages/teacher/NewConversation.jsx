import React, { useState, useCallback } from 'react';
import { Select, Button, Spin, message } from 'antd';
import {
  CalendarOutlined, TeamOutlined, ReloadOutlined, MessageOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import courseApi from '../../api/courseApi';
import userApi from '../../api/userApi';
import './TeacherMessages.css';

const { Option } = Select;

function getCourseCode(course) {
  return course?.subject || `C-${course?.id ?? ''}`;
}

function formatCourseLabel(course) {
  if (!course) return '';
  return `${course.name} (${getCourseCode(course)})`;
}

function displayStudentName(student) {
  const name = student.name || student.username || '未知学生';
  return name.endsWith('同学') ? name : `${name}同学`;
}

export default function NewConversation() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState(null);
  const [students, setStudents] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const fetchCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const data = res?.data?.content || res?.data || res || [];
      const list = Array.isArray(data) ? data : [];
      setCourses(list);
      setCourseId((prev) => prev ?? list[0]?.id ?? null);
    } catch {
      setCourses([]);
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  const fetchStudents = useCallback(async (id) => {
    if (!id) {
      setStudents([]);
      return;
    }
    setLoadingStudents(true);
    try {
      const res = await userApi.getMyStudents({ courseId: id });
      const data = res?.data || res || [];
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      message.error(err.message || '获取学生列表失败');
      setStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  React.useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  React.useEffect(() => {
    if (courseId) fetchStudents(courseId);
  }, [courseId, fetchStudents]);

  function handleRefresh() {
    fetchCourses();
    if (courseId) fetchStudents(courseId);
    message.success('列表已刷新');
  }

  function handleStartChat(student) {
    message.success(`正在打开与 ${displayStudentName(student)} 的对话…`);
    navigate('/teacher/messages', {
      state: {
        courseId,
        studentId: student.id,
        studentName: student.name || student.username,
      },
    });
  }

  return (
    <div className="messages-page new-chat-page">
      <div className="page-header">
        <h1 className="page-title">新建对话</h1>
        <Button
          className="btn-refresh"
          icon={<ReloadOutlined />}
          onClick={handleRefresh}
          loading={loadingCourses || loadingStudents}
        >
          刷新列表
        </Button>
      </div>

      <div className="cards-row">
        <div className="panel-card">
          <div className="panel-card-head">
            <CalendarOutlined className="panel-card-head-icon" />
            选择课程
          </div>
          <div className="panel-card-body">
            <span className="field-label">选择课程：</span>
            <Select
              className="field-select"
              placeholder="请选择课程"
              value={courseId}
              onChange={setCourseId}
              loading={loadingCourses}
            >
              {courses.map((c) => (
                <Option key={c.id} value={c.id}>
                  {formatCourseLabel(c)}
                </Option>
              ))}
            </Select>
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-card-head">
            <TeamOutlined className="panel-card-head-icon" />
            可聊天用户
          </div>
          <div className="panel-card-body">
            <Spin spinning={loadingStudents}>
              {!courseId ? (
                <div className="list-empty">请先选择课程</div>
              ) : students.length === 0 ? (
                <div className="list-empty">该课程暂无选课学生</div>
              ) : (
                <div className="user-list">
                  {students.map((student) => (
                    <div key={student.id} className="user-list-item">
                      <div className="user-info">
                        <div className="user-name">{displayStudentName(student)}</div>
                        <div className="user-no">
                          学号：
                          {student.studentNo || student.username || '—'}
                        </div>
                      </div>
                      <Button
                        type="primary"
                        className="btn-start-chat"
                        icon={<MessageOutlined />}
                        onClick={() => handleStartChat(student)}
                      >
                        开始聊天
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Spin>
          </div>
        </div>
      </div>

      <div className="page-footer">
        <div className="page-footer-tag">互动交流板块</div>
        <div>© 2025 智囊 SmartEdu - 教学实训智能体软件 | 基于 DeepSeek 大模型</div>
      </div>
    </div>
  );
}
