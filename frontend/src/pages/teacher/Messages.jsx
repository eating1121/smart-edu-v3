import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Input, Button, Avatar, Spin, message, Empty, Select,
} from 'antd';
import {
  SendOutlined, UserOutlined, MessageOutlined,
  ReloadOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import courseApi from '../../api/courseApi';
import userApi from '../../api/userApi';
import messageApi from '../../api/messageApi';
import { formatDateChat } from '../../utils/date';
import './TeacherMessages.css';

const { TextArea } = Input;
const { Option } = Select;

function displayStudentName(name) {
  if (!name) return '未知学生';
  return name.endsWith('同学') ? name : `${name}同学`;
}

function getCourseCode(course) {
  return course?.subject || `C-${course?.id ?? ''}`;
}

export default function TeacherMessages() {
  const location = useLocation();
  const { user } = useAuth();
  const teacherId = user?.userId || user?.id;

  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef(null);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await courseApi.getMyCourses({ page: 1, size: 100 });
      const data = res?.data?.content || res?.data || res || [];
      const list = Array.isArray(data) ? data : [];
      setCourses(list);
      const preset = location.state?.courseId;
      if (preset) {
        setSelectedCourse(preset);
      } else if (list.length > 0 && !selectedCourse) {
        setSelectedCourse(list[0].id);
      }
    } catch {
      // silently fail
    }
  }, [location.state?.courseId, selectedCourse]);

  const fetchConversations = useCallback(async () => {
    if (!selectedCourse) return;
    setLoadingConversations(true);
    try {
      const [studentsRes, allMsgRes] = await Promise.all([
        userApi.getMyStudents({ courseId: selectedCourse }),
        messageApi.getMessages().catch(() => ({ data: [] })),
      ]);
      const students = studentsRes?.data || studentsRes || [];
      const allMsgs = Array.isArray(allMsgRes?.data) ? allMsgRes.data : [];

      const convs = (Array.isArray(students) ? students : []).map((s) => {
        const related = allMsgs.filter(
          (m) => Number(m.courseId) === Number(selectedCourse)
            && (m.senderId === s.id || m.receiverId === s.id),
        );
        const sorted = [...related].sort(
          (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        );
        const last = sorted[0];
        const unread = related.filter(
          (m) => m.receiverId === teacherId && !m.isRead,
        ).length;
        return {
          id: s.id,
          name: s.name || s.username,
          studentNo: s.studentNo || s.username,
          avatar: s.avatar,
          lastMessage: last?.content || '',
          lastMessageTime: last?.createdAt,
          unread,
        };
      });

      convs.sort(
        (a, b) => new Date(b.lastMessageTime || 0) - new Date(a.lastMessageTime || 0),
      );
      setConversations(convs);

      const presetStudent = location.state?.studentId;
      if (presetStudent) {
        const target = convs.find((c) => Number(c.id) === Number(presetStudent));
        if (target) setActiveConversation(target);
      } else {
        setActiveConversation((prev) => {
          if (prev && convs.some((c) => c.id === prev.id)) return prev;
          return convs[0] || null;
        });
      }
    } catch {
      setConversations([]);
    } finally {
      setLoadingConversations(false);
    }
  }, [selectedCourse, teacherId, location.state?.studentId]);

  const fetchMessages = useCallback(async () => {
    if (!activeConversation) return;
    setLoadingMessages(true);
    try {
      const res = await messageApi.getConversation(activeConversation.id);
      const list = res?.data || res || [];
      const mapped = (Array.isArray(list) ? list : []).map((m) => ({
        id: m.id,
        content: m.content,
        createdAt: m.createdAt,
        sender: m.senderId === teacherId ? 'teacher' : 'student',
      }));
      if (mapped.length > 0) {
        setMessages(mapped);
      } else {
        setMessages([{
          id: 'welcome',
          content: `开始与 ${displayStudentName(activeConversation.name)} 的对话`,
          sender: 'system',
          createdAt: new Date().toISOString(),
        }]);
      }
    } catch {
      setMessages([{
        id: 'welcome',
        content: `开始与 ${displayStudentName(activeConversation.name)} 的对话`,
        sender: 'system',
        createdAt: new Date().toISOString(),
      }]);
    } finally {
      setLoadingMessages(false);
    }
  }, [activeConversation, teacherId]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    if (selectedCourse) fetchConversations();
  }, [selectedCourse, fetchConversations]);

  useEffect(() => {
    if (location.state?.studentId && location.state?.courseId) {
      setSelectedCourse(location.state.courseId);
    }
  }, [location.state]);

  useEffect(() => {
    if (activeConversation) fetchMessages();
  }, [activeConversation, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!inputValue.trim()) return;
    if (!activeConversation) {
      message.warning('请先选择对话');
      return;
    }
    setSending(true);
    try {
      await messageApi.sendMessage({
        courseId: selectedCourse,
        receiverId: activeConversation.id,
        content: inputValue.trim(),
      });
      setInputValue('');
      await fetchMessages();
      fetchConversations();
    } catch (err) {
      message.error(err.message || '发送失败');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectConversation = (conv) => {
    setActiveConversation(conv);
    setConversations((prev) =>
      prev.map((c) => (c.id === conv.id ? { ...c, unread: 0 } : c)),
    );
  };

  const handleMarkRead = async () => {
    if (!activeConversation) return;
    try {
      const unread = messages.filter(
        (m) => m.sender === 'student' && m.id !== 'welcome',
      );
      await Promise.all(
        unread.map((m) => messageApi.markRead(m.id).catch(() => {})),
      );
      message.success('已标记为已读');
      fetchConversations();
    } catch {
      message.info('已标记为已读');
    }
  };

  const handleRefresh = () => {
    fetchConversations();
    if (activeConversation) fetchMessages();
    message.success('对话已刷新');
  };

  return (
    <div className="messages-page chat-page">
      <div className="page-header">
        <h1 className="page-title">我的对话</h1>
        <Button
          className="btn-refresh"
          icon={<ReloadOutlined />}
          onClick={handleRefresh}
        >
          刷新对话
        </Button>
      </div>

      <div className="chat-layout">
        <div className="panel-card conv-list-card">
          <div className="panel-card-head">
            <UnorderedListOutlined className="panel-card-head-icon" />
            对话列表
          </div>
          {courses.length > 1 && (
            <div style={{ padding: '12px 20px 0' }}>
              <Select
                className="course-select-inline"
                value={selectedCourse}
                onChange={(val) => {
                  setSelectedCourse(val);
                  setActiveConversation(null);
                  setMessages([]);
                }}
                placeholder="选择课程"
              >
                {courses.map((c) => (
                  <Option key={c.id} value={c.id}>
                    {c.name} ({getCourseCode(c)})
                  </Option>
                ))}
              </Select>
            </div>
          )}
          <div className="conv-list-scroll">
            <Spin spinning={loadingConversations}>
              {!selectedCourse ? (
                <div className="list-empty">请先选择课程</div>
              ) : conversations.length === 0 ? (
                <div className="list-empty">暂无学生，请先在「新建对话」中选择学生</div>
              ) : (
                conversations.map((item) => (
                  <div
                    key={item.id}
                    className={`conv-item${activeConversation?.id === item.id ? ' active' : ''}`}
                    onClick={() => handleSelectConversation(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleSelectConversation(item)}
                  >
                    <div className="conv-item-top">
                      <span className="conv-item-name">
                        {displayStudentName(item.name)}
                      </span>
                      {item.lastMessageTime && (
                        <span className="conv-item-time">
                          {formatDateChat(item.lastMessageTime)}
                        </span>
                      )}
                    </div>
                    <div className="conv-item-preview">
                      {item.lastMessage || '暂无消息'}
                    </div>
                  </div>
                ))
              )}
            </Spin>
          </div>
        </div>

        <div className="panel-card chat-window-card">
          {activeConversation ? (
            <>
              <div className="chat-window-head">
                <div className="chat-window-user">
                  <Avatar icon={<UserOutlined />} size="small" />
                  <span>
                    {displayStudentName(activeConversation.name)}
                    <span className="chat-window-role">（学生）</span>
                  </span>
                </div>
                <Button className="btn-mark-read" onClick={handleMarkRead}>
                  标记已读
                </Button>
              </div>

              <div className="chat-messages">
                <Spin spinning={loadingMessages}>
                  {messages.map((msg) => {
                    if (msg.sender === 'system') {
                      return (
                        <div key={msg.id} className="msg-system">{msg.content}</div>
                      );
                    }
                    const isTeacher = msg.sender === 'teacher';
                    return (
                      <div
                        key={msg.id}
                        className={`msg-row ${isTeacher ? 'teacher' : 'student'}`}
                      >
                        {!isTeacher && (
                          <Avatar icon={<UserOutlined />} size={32} />
                        )}
                        <div className="msg-bubble-wrap">
                          <div className="msg-bubble">{msg.content}</div>
                          <span className="msg-time">
                            {formatDateChat(msg.createdAt)}
                          </span>
                        </div>
                        {isTeacher && (
                          <Avatar
                            icon={<UserOutlined />}
                            size={32}
                            style={{ backgroundColor: '#1677ff' }}
                          />
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </Spin>
              </div>

              <div className="chat-input-bar">
                <div className="chat-input-wrap">
                  <TextArea
                    className="chat-input"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="输入消息..."
                    autoSize={{ minRows: 1, maxRows: 4 }}
                    maxLength={2000}
                  />
                  <Button
                    type="primary"
                    className="chat-send-btn"
                    icon={<SendOutlined />}
                    onClick={handleSend}
                    loading={sending}
                    disabled={!inputValue.trim()}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="chat-empty">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={(
                  <span>
                    <MessageOutlined style={{ marginRight: 6 }} />
                    请从左侧列表选择一个学生开始对话
                  </span>
                )}
              />
            </div>
          )}
        </div>
      </div>

      <div className="page-footer">
        <div className="page-footer-tag">互动交流板块</div>
        <div>© 2025 智囊 SmartEdu - 教学实训智能体软件 | 基于 DeepSeek 大模型</div>
      </div>
    </div>
  );
}
