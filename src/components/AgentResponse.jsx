/*
[GENAI USE]

[prompt]: Implement the ticket (ai_agent_ui_ticket.md: "[Travel Agent] Return structured responses and render suggestions as collapsible cards").

[response]: AgentResponse renders the travel agent's structured reply by its "kind": "suggestions" shows the
summary, category filter chips (only categories that are present, plus "All N") and SuggestionCards; every
other kind shows the summary as prose. Filtering happens here, with no new model call. follow_ups render as
chips that hand the question back to the popup to submit. AgentResponseSkeleton is the 3-card loading state.

[reflection]:
*/

import { useState } from 'react';
import SuggestionCard from './SuggestionCard';

/* [GENAI USE]: structured travel agent reply; the popup remounts it (via key) for each new reply, which resets the filter */
export default function AgentResponse({ response, onFollowUp }) {
  const [activeCategory, setActiveCategory] = useState('all');

  // the server always sends this shape, but guard anyway so an unexpected payload can't crash the popup
  const summary = typeof response?.summary === 'string' ? response.summary : '';
  const items = response?.kind === 'suggestions' && Array.isArray(response.items) ? response.items : [];
  const followUps = Array.isArray(response?.follow_ups) ? response.follow_ups : [];

  const categories = [...new Set(items.map((item) => item.category))];
  // keys use the position in the full list, so a card keeps its expanded state when the filter changes
  const keyedItems = items.map((item, index) => ({ item, key: `${index}-${item.title}` }));
  const visibleItems = activeCategory === 'all' ? keyedItems : keyedItems.filter(({ item }) => item.category === activeCategory);

  return (
    <section className="ai-response" aria-label="Personal Travel Agent's response">
      <p className="ai-response-label">Personal Travel Agent</p>
      <p className="ai-response-text">{summary}</p>

      {items.length > 0 && (
        <>
          {categories.length > 1 && (
            <div className="ai-chips" role="group" aria-label="Filter suggestions by category">
              <button
                type="button"
                className="ai-chip"
                aria-pressed={activeCategory === 'all'}
                onClick={() => setActiveCategory('all')}
              >
                All {items.length}
              </button>
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className="ai-chip ai-chip--category"
                  aria-pressed={activeCategory === category}
                  onClick={() => setActiveCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          )}
          <ul className="suggestion-list">
            {visibleItems.map(({ item, key }) => (
              <SuggestionCard key={key} item={item} />
            ))}
          </ul>
        </>
      )}

      {followUps.length > 0 && (
        <div className="ai-follow-ups">
          <p className="ai-follow-ups-label">Ask next</p>
          <div className="ai-chips">
            {followUps.map((question, index) => (
              <button
                key={`${question}-${index}`}
                type="button"
                className="ai-chip ai-chip--follow-up"
                onClick={() => onFollowUp(question)}
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* [GENAI USE]: loading skeleton, 3 card placeholders shown while waiting for the agent */
export function AgentResponseSkeleton() {
  return (
    <div className="ai-response ai-response--loading" aria-busy="true">
      <p className="ai-response-label">Personal Travel Agent</p>
      <span className="visually-hidden">Thinking…</span>
      <div className="skeleton-line" aria-hidden="true" />
      <div className="skeleton-line skeleton-line--short" aria-hidden="true" />
      <ul className="suggestion-list" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <li key={n} className="suggestion-card suggestion-card--skeleton">
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-line--short" />
          </li>
        ))}
      </ul>
    </div>
  );
}
