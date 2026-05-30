/** 与成绩批改页一致的计分逻辑（单一数据源） */

export function isSubjectiveType(type) {
  return type === 'SUBJECTIVE' || type === 'ESSAY';
}

export function roundScore(n) {
  return Math.round(n * 10) / 10;
}

/** AI 分：各题 scoreEarned 之和 */
export function computeAiTotal(answers) {
  return roundScore(
    answers.reduce((sum, a) => sum + (a.scoreEarned || 0), 0),
  );
}

/** 人工分：有主观题 teacherScore 时返回合计，否则 null */
export function computeManualTotal(answers) {
  const hasSubjectiveManual = answers.some(
    (a) =>
      isSubjectiveType(a.question?.type) &&
      a.teacherScore !== null &&
      a.teacherScore !== undefined,
  );
  if (!hasSubjectiveManual) return null;

  return roundScore(
    answers.reduce((sum, a) => {
      if (isSubjectiveType(a.question?.type)) {
        if (a.teacherScore != null) return sum + a.teacherScore;
        return sum + (a.scoreEarned || 0);
      }
      return sum + (a.scoreEarned || 0);
    }, 0),
  );
}

/** 单题有效得分（批改/分析共用） */
export function effectiveAnswerScore(answer) {
  if (
    isSubjectiveType(answer.question?.type) &&
    answer.teacherScore != null &&
    answer.teacherScore !== undefined
  ) {
    return answer.teacherScore;
  }
  return answer.scoreEarned || 0;
}

/** 成绩分析/列表展示用的有效总分：有人工分用人工分，否则用 AI 分 */
export function computeScoreSummary(record) {
  const answers = record.answerDetails || [];
  const aiScore = computeAiTotal(answers);
  const manualScore = computeManualTotal(answers);
  const manualGraded = manualScore != null;

  const teacherComment =
    answers.find((a) => a.teacherComment)?.teacherComment || '';

  return {
    aiScore,
    manualScore,
    finalScore: manualScore ?? aiScore,
    teacherComment,
    manualGraded,
  };
}

/** 根据 answerDetails 计算并返回应对外展示的有效总分 */
export function resolveRecordFinalScore(record) {
  return computeScoreSummary(record).finalScore;
}
