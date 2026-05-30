const STORAGE_KEY = 'smartedu_generated_exam_drafts';

export function loadGeneratedExamDrafts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveGeneratedExamDraft(draft) {
  const list = loadGeneratedExamDrafts();
  const entry = {
    localId: draft.localId || `local-${Date.now()}`,
    examId: draft.examId || null,
    examName: draft.examName || '未命名测评',
    courseId: draft.courseId,
    courseName: draft.courseName || '',
    totalScore: draft.totalScore,
    markdown: draft.markdown || '',
    createdAt: draft.createdAt || new Date().toISOString(),
  };
  const idx = list.findIndex(
    (item) => (entry.examId && item.examId === entry.examId)
      || item.localId === entry.localId,
  );
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...entry };
  } else {
    list.unshift(entry);
  }
  const trimmed = list.slice(0, 50);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  return entry;
}

export function removeGeneratedExamDraft(localId) {
  const list = loadGeneratedExamDrafts().filter((item) => item.localId !== localId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}
