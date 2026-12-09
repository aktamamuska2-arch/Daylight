import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAssistantOutput } from './aiParser';

test('parseAssistantOutput extracts valid structured actions and rejects invalid ranges', () => {
  const raw = `I prepared your schedule for tomorrow.
\`\`\`json
{
  "summary": "Schedule math study and break",
  "message": "Here is your proposed math study block and break.",
  "actions": [
    {
      "type": "create_event",
      "title": "Mathematics Study",
      "startTime": "2026-12-09T08:00:00.000Z",
      "endTime": "2026-12-09T10:00:00.000Z",
      "category": "study",
      "reminderMinutesBefore": 15
    },
    {
      "type": "create_event",
      "title": "Study Break",
      "startTime": "2026-12-09T10:00:00.000Z",
      "endTime": "2026-12-09T10:30:00.000Z",
      "category": "break",
      "reminderMinutesBefore": 5
    },
    {
      "type": "create_task",
      "title": "Review calculus problem set",
      "priority": "high",
      "category": "Study",
      "subtasks": ["Exercises 1-5", "Check solutions"]
    }
  ]
}
\`\`\``;

  const parsed = parseAssistantOutput(raw);
  assert.ok(parsed.proposal);
  assert.equal(parsed.proposal?.actions.length, 3);
  assert.equal(parsed.proposal?.status, 'pending');
  assert.equal(parsed.validationErrors.length, 0);
  assert.equal(parsed.replyText, 'Here is your proposed math study block and break.');
});

test('parseAssistantOutput filters out events with inverted time ranges', () => {
  const raw = JSON.stringify({
    summary: 'Invalid event test',
    message: 'Check range',
    actions: [
      {
        type: 'create_event',
        title: 'Broken Block',
        startTime: '2026-12-09T12:00:00.000Z',
        endTime: '2026-12-09T10:00:00.000Z',
        category: 'focus',
      },
    ],
  });

  const parsed = parseAssistantOutput(raw);
  assert.equal(parsed.proposal, null);
  assert.equal(parsed.validationErrors.length, 1);
});

test('parseAssistantOutput returns plain markdown responses untouched', () => {
  const raw = 'Here are three ways to structure your morning deep work block.';
  const parsed = parseAssistantOutput(raw);
  assert.equal(parsed.proposal, null);
  assert.equal(parsed.replyText, raw);
});
