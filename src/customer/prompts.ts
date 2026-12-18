import { act } from '../store';

export const PROMPTS = ['Dinner under ₹500 per person', 'Birthday dinner for six', 'Cafés near IIT Bombay', 'Best Italian with student offers', 'Quick meal before a college event'];

export function startAI(text?: string) {
  act.go('ai');
  if (text) setTimeout(() => window.dispatchEvent(new CustomEvent('ai-send', { detail: text })), 60);
}
