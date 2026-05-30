import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Modal, Button, Input, InputNumber, Tag, Typography, message, Spin,
} from 'antd';
import {
  EditOutlined, CloseOutlined, SaveOutlined, CheckCircleOutlined,
  RobotOutlined, UserOutlined,
} from '@ant-design/icons';
import examApi from '../../api/examApi';
import { formatDate } from '../../utils/date';
import './GradingModal.css';

const { Text } = Typography;
const { TextArea } = Input;

const TYPE_LABELS = {
  CHOICE: '选择题',
  JUDGE: '判断题',
  FILL_BLANK: '填空题',
  ESSAY: '解答题',
  SUBJECTIVE: '解答题',
  MULTIPLE_CHOICE: '多选题',
};

function isSubjective(type) {
  return type === 'ESSAY' || type === 'SUBJECTIVE';
}

function getAnswerAiScore(answer) {
  return answer.aiScore ?? answer.scoreEarned ?? 0;
}

function getAnswerTeacherScore(answer) {
  if (answer.teacherScore != null && answer.teacherScore !== undefined) {
    return answer.teacherScore;
  }
  return null;
}

function formatAnswerDisplay(type, value) {
  if (!value && value !== 0) return '未作答';
  if (type === 'JUDGE') {
    if (value === 'true') return '正确';
    if (value === 'false') return '错误';
  }
  return String(value);
}

function normalizeSelectedKeys(type, value) {
  if (!value) return [];
  if (type === 'MULTIPLE_CHOICE') {
    return String(value).split(',').map((v) => v.trim()).filter(Boolean);
  }
  return [String(value).trim()];
}

export default function GradingModal({
  open,
  readOnly = false,
  record,
  exam,
  onClose,
  onSaved,
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [finalScore, setFinalScore] = useState(0);
  const [teacherComment, setTeacherComment] = useState('');
  const [questionStates, setQuestionStates] = useState({});
  const [finalTouched, setFinalTouched] = useState(false);

  const examId = exam?.id || record?.examId;
  const studentId = record?.studentId || record?.userId;

  useEffect(() => {
    if (!open || !examId || !studentId) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await examApi.getSubmissionDetail(examId, studentId);
        const data = res?.data || res;
        if (cancelled) return;

        setDetail(data);
        setTeacherComment(data.teacherComment || '');
        const initialManual = data.manualScore ?? data.finalScore ?? null;
        setFinalScore(initialManual ?? data.aiScore ?? 0);
        setFinalTouched(data.manualScore != null);

        const states = {};
        (data.answers || []).forEach((a) => {
          states[a.answerDetailId || a.id] = {
            aiScore: getAnswerAiScore(a),
            teacherScore: getAnswerTeacherScore(a),
            comment: a.teacherComment || '',
          };
        });
        setQuestionStates(states);
      } catch (err) {
        message.error(err.message || '加载试卷详情失败');
        onClose?.();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, examId, studentId, onClose]);

  const answers = detail?.answers || [];

  const computeTotalsFromStates = useCallback(() => {
    let ai = 0;
    let manual = 0;
    answers.forEach((a) => {
      const id = a.answerDetailId || a.id;
      const state = questionStates[id];
      const aiPart = state?.aiScore ?? getAnswerAiScore(a);
      ai += Number(aiPart) || 0;
      if (isSubjective(a.type)) {
        const t = state?.teacherScore ?? getAnswerTeacherScore(a);
        manual += t != null ? Number(t) : Number(aiPart) || 0;
      } else {
        manual += Number(aiPart) || 0;
      }
    });
    return {
      ai: Math.round(ai * 10) / 10,
      manual: Math.round(manual * 10) / 10,
    };
  }, [answers, questionStates]);

  const totals = computeTotalsFromStates();
  const displayFinalScore = finalTouched ? finalScore : totals.manual;

  const aiScore = totals.ai || (detail?.aiScore ?? record?.aiScore ?? 0);
  const hasManualGrade = answers.some((a) => {
    if (!isSubjective(a.type)) return false;
    const id = a.answerDetailId || a.id;
    return (questionStates[id]?.teacherScore ?? getAnswerTeacherScore(a)) != null;
  });
  const manualScoreDisplay = hasManualGrade || finalTouched
    ? displayFinalScore
    : (detail?.manualScore ?? null);

  const updateQuestionState = (answerDetailId, field, value) => {
    setQuestionStates((prev) => ({
      ...prev,
      [answerDetailId]: { ...prev[answerDetailId], [field]: value },
    }));
    if (field === 'teacherScore' && !finalTouched) {
      setFinalTouched(true);
    }
  };

  const handleQuestionAiGrade = (answer) => {
    const id = answer.answerDetailId || answer.id;
    const aiScoreValue = getAnswerAiScore(answer) > 0
      ? getAnswerAiScore(answer)
      : Math.round((answer.maxScore || 0) * 0.75 * 10) / 10;
    updateQuestionState(id, 'aiScore', aiScoreValue);
    message.success('已应用 AI 单题评分');
  };

  const handleSave = async () => {
    if (!examId || !studentId) return;
    setSaving(true);
    try {
      const questionScores = answers
        .filter((a) => isSubjective(a.type))
        .map((a) => {
          const id = a.answerDetailId || a.id;
          const teacherScore = questionStates[id]?.teacherScore ?? getAnswerTeacherScore(a);
          return {
            answerDetailId: id,
            score: teacherScore ?? 0,
            comment: questionStates[id]?.comment || '',
          };
        });

      await examApi.gradeSubmission(examId, studentId, {
        totalScore: displayFinalScore,
        comment: teacherComment,
        questionScores,
      });
      message.success('评分保存成功');
      onSaved?.();
      onClose?.();
    } catch (err) {
      message.error(err.message || '保存评分失败');
    } finally {
      setSaving(false);
    }
  };

  const renderChoiceOptions = (answer) => {
    const selected = normalizeSelectedKeys(answer.type, answer.answerContent);
    const options = answer.options?.length
      ? answer.options
      : [{ key: 'true', label: '正确' }, { key: 'false', label: '错误' }];

    return (
      <div className="grading-options">
        {options.map((opt) => {
          const isSelected = selected.includes(opt.key);
          return (
            <div
              key={opt.key}
              className={`grading-option${isSelected ? ' grading-option-selected' : ''}`}
            >
              <span className="grading-option-key">{opt.key}.</span>
              <span className="grading-option-label">{opt.label}</span>
              {isSelected && (
                <Tag color="blue" className="grading-option-tag">
                  <CheckCircleOutlined /> 学生选择
                </Tag>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderQuestion = (answer) => {
    const id = answer.answerDetailId || answer.id;
    const qAiScore = questionStates[id]?.aiScore ?? getAnswerAiScore(answer);
    const qTeacherScore = questionStates[id]?.teacherScore ?? getAnswerTeacherScore(answer);
    const qComment = questionStates[id]?.comment ?? '';
    const type = answer.type || 'CHOICE';
    const showPerQuestionGrade = isSubjective(type);

    return (
      <div key={id} className="grading-question-card">
        <div className="grading-question-head">
          <div className="grading-question-meta">
            <Tag color="blue">第{answer.index}题</Tag>
            <Tag>{TYPE_LABELS[type] || type}</Tag>
            <Text type="secondary">{answer.maxScore}分</Text>
          </div>
        </div>

        <div className="grading-question-content">{answer.content}</div>

        {(type === 'CHOICE' || type === 'MULTIPLE_CHOICE' || type === 'JUDGE') && renderChoiceOptions(answer)}

        <div className="grading-answer-box grading-answer-student">
          <div className="grading-answer-label">学生答案</div>
          <div className="grading-answer-value">
            {formatAnswerDisplay(type, answer.answerContent)}
          </div>
        </div>

        {answer.correctAnswer && !isSubjective(type) && (
          <div className="grading-answer-box grading-answer-reference">
            <div className="grading-answer-label">
              <CheckCircleOutlined /> 参考答案
            </div>
            <div className="grading-answer-value">
              {formatAnswerDisplay(type, answer.correctAnswer)}
            </div>
          </div>
        )}

        {answer.aiAnalysis && (
          <div className="grading-answer-box grading-answer-analysis">
            <div className="grading-answer-label">
              <RobotOutlined /> 答案解析
            </div>
            <div className="grading-answer-value">{answer.aiAnalysis}</div>
          </div>
        )}

        {showPerQuestionGrade && (
          <div className="grading-question-grade-row">
            <div className="grading-question-grade-field">
              <Text>AI评分：</Text>
              <InputNumber
                min={0}
                max={answer.maxScore}
                value={qAiScore}
                disabled
                className="grading-score-input grading-score-input-ai"
              />
              <Text type="secondary">/ {answer.maxScore} 分</Text>
            </div>
            <div className="grading-question-grade-field">
              <Text>老师评分：</Text>
              <InputNumber
                min={0}
                max={answer.maxScore}
                value={qTeacherScore}
                disabled={readOnly}
                placeholder="待评"
                onChange={(val) => {
                  const nextTeacher = val ?? 0;
                  updateQuestionState(id, 'teacherScore', nextTeacher);
                  setFinalTouched(true);
                  let manual = 0;
                  answers.forEach((a) => {
                    const aid = a.answerDetailId || a.id;
                    const state = questionStates[aid];
                    const aiPart = state?.aiScore ?? getAnswerAiScore(a);
                    if (isSubjective(a.type)) {
                      const t = aid === id
                        ? nextTeacher
                        : (state?.teacherScore ?? getAnswerTeacherScore(a));
                      manual += t != null ? Number(t) : Number(aiPart) || 0;
                    } else {
                      manual += Number(aiPart) || 0;
                    }
                  });
                  setFinalScore(Math.round(manual * 10) / 10);
                }}
                className="grading-score-input grading-score-input-teacher"
              />
              <Text type="secondary">/ {answer.maxScore} 分</Text>
            </div>
            {!readOnly && (
              <Button
                size="small"
                icon={<RobotOutlined />}
                className="grading-ai-btn"
                onClick={() => handleQuestionAiGrade(answer)}
              >
                采用AI分
              </Button>
            )}
            <Input
              placeholder="可选：对此题的评语或建议"
              value={qComment}
              disabled={readOnly}
              onChange={(e) => updateQuestionState(id, 'comment', e.target.value)}
              className="grading-question-comment"
            />
          </div>
        )}
      </div>
    );
  };

  const studentName = detail?.studentName || record?.studentName || record?.userName || '未知学生';
  const examTitle = detail?.examTitle || record?.examTitle || exam?.title || '';

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={1100}
      className="grading-modal"
      destroyOnClose
      footer={null}
      closable={false}
      centered
    >
      <div className="grading-modal-header">
        <div className="grading-modal-title">
          <EditOutlined />
          <span>成绩批改</span>
        </div>
        <Button type="text" icon={<CloseOutlined />} onClick={onClose} className="grading-modal-close" />
      </div>

      <div className="grading-modal-subheader">
        <div className="grading-student-info">
          <UserOutlined className="grading-student-icon" />
          <div>
            <div className="grading-student-name">{studentName}</div>
            <div className="grading-student-meta">
              {examTitle}
              {detail?.submittedAt && (
                <> · 提交时间：{formatDate(detail.submittedAt, 'YYYY/M/D HH:mm')}</>
              )}
            </div>
          </div>
        </div>
        <div className="grading-score-summary">
          <div className="grading-score-item">
            <div className="grading-score-label">AI评分</div>
            <div className="grading-score-value ai">{aiScore}</div>
          </div>
          <div className="grading-score-item">
            <div className="grading-score-label">人工评分</div>
            <div className="grading-score-value manual">
              {manualScoreDisplay != null ? manualScoreDisplay : '-'}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grading-modal-loading"><Spin size="large" tip="加载试卷中..." /></div>
      ) : (
        <div className="grading-modal-body">
          <div className="grading-questions-panel">
            {answers.map(renderQuestion)}
          </div>

          <div className="grading-sidebar">
            <div className="grading-sidebar-title">评分面板</div>

            <div className="grading-sidebar-field">
              <label>人工总分：</label>
              <InputNumber
                min={0}
                max={detail?.maxScore || 100}
                value={displayFinalScore}
                disabled={readOnly}
                onChange={(val) => {
                  setFinalTouched(true);
                  setFinalScore(val ?? 0);
                }}
                className="grading-final-score-input"
              />
              <Text type="secondary">/ {detail?.maxScore || 100} 分（与列表「人工评分」一致）</Text>
            </div>

            <div className="grading-sidebar-field">
              <label>教师评语：</label>
              <TextArea
                rows={6}
                placeholder="请输入教师评语（可选）..."
                value={teacherComment}
                disabled={readOnly}
                onChange={(e) => setTeacherComment(e.target.value)}
              />
            </div>

            <div className="grading-sidebar-tips">
              <div className="grading-sidebar-tips-title">评分说明</div>
              <ul>
                <li>AI 评分来自自动批改，保存后不会被覆盖</li>
                <li>主观题请单独填写「老师评分」，与 AI 分区分</li>
                <li>您可以根据学生实际作答情况调整老师评分</li>
                <li>建议提供详细的评语和改进建议</li>
                <li>每道题可单独评分和评语</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grading-modal-footer">
        <Button icon={<CloseOutlined />} onClick={onClose}>
          {readOnly ? '关闭' : '取消'}
        </Button>
        {!readOnly && (
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            className="grading-save-btn"
            onClick={handleSave}
          >
            保存评分
          </Button>
        )}
      </div>
    </Modal>
  );
}
