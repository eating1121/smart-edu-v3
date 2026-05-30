import React from 'react';
import { Tag, Typography } from 'antd';

const { Title, Paragraph, Text } = Typography;

function parseBlocks(markdown) {
  return (markdown || '').split(/(?=^### )/m).filter(Boolean);
}

function renderBlock(block, index) {
  const lines = block.trim().split('\n');
  const titleLine = lines[0]?.replace(/^###\s*/, '') || `题目 ${index + 1}`;

  const fields = {};
  const options = [];
  let currentKey = null;

  lines.slice(1).forEach((line) => {
    const trimmed = line.trim();
    const boldField = trimmed.match(/^\*\*(.+?)\*\*[：:]\s*(.*)$/);
    if (boldField) {
      currentKey = boldField[1];
      fields[currentKey] = boldField[2];
      return;
    }
    if (/^[A-D][.、．]/.test(trimmed)) {
      options.push(trimmed);
      currentKey = null;
      return;
    }
    if (currentKey && trimmed) {
      fields[currentKey] = `${fields[currentKey] || ''}${fields[currentKey] ? '\n' : ''}${trimmed}`;
    } else if (trimmed && !trimmed.startsWith('**')) {
      fields['题目'] = fields['题目'] ? `${fields['题目']}\n${trimmed}` : trimmed;
    }
  });

  return (
    <div
      key={index}
      style={{
        marginBottom: 20,
        padding: 16,
        border: '1px solid #f0f0f0',
        borderRadius: 8,
        background: '#fff',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text strong>第{index + 1}题{fields['分值建议'] ? ` (${fields['分值建议'].replace(/分$/, '')}分)` : ''}</Text>
        {fields['知识点'] && <Tag color="blue">知识点: {fields['知识点']}</Tag>}
      </div>
      {fields['题目'] && <Paragraph style={{ marginBottom: 12 }}>{fields['题目']}</Paragraph>}
      {options.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          {options.map((opt) => <div key={opt} style={{ marginBottom: 4 }}>{opt}</div>)}
        </div>
      )}
      {fields['正确答案'] && (
        <div style={{ background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 6, padding: '8px 12px', marginBottom: 8 }}>
          <Text strong style={{ color: '#389e0d' }}>参考答案：</Text> {fields['正确答案']}
        </div>
      )}
      {fields['解析'] && (
        <div style={{ background: '#e6f4ff', border: '1px solid #91caff', borderRadius: 6, padding: '8px 12px' }}>
          <Text strong style={{ color: '#1677ff' }}>解析：</Text> {fields['解析']}
        </div>
      )}
    </div>
  );
}

export default function ExamMarkdownPreview({ content, markdown }) {
  const text = content || markdown || '';
  if (!text.trim()) {
    return (
      <div style={{ color: '#999', textAlign: 'center', padding: 40 }}>
        生成试卷后将在此显示实时预览
      </div>
    );
  }

  const blocks = parseBlocks(text);
  if (blocks.length === 0) {
    return <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{text}</pre>;
  }

  return (
    <div>
      <Title level={5} style={{ marginTop: 0 }}>试卷预览</Title>
      {blocks.map((block, i) => renderBlock(block, i))}
    </div>
  );
}
