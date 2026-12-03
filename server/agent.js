/*
[GENAI USE]

[prompt]: Implement this information hiding principle into the code on a new branch (move everything agent-related
out of index.js behind a single function, so the agent can be swapped without touching the routes or the frontend).

[response]: The travel agent now lives in this module. The only export is getAgentReply(trip, message), which always
resolves to { kind, summary, items, follow_ups } or throws if the agent can't be reached. The model, prompt, Zod schema,
retry/fallback logic and the LLM_STUB mode are private to this file, so swapping the agent only changes this file.
The code inside was moved from index.js unchanged; only the /chat handler's logic was reshaped into getAgentReply.

[reflection]: I realized that the code for the Agent that was previously in index.js was pretty independent, and the design choice of which AI agent could very easily 
have been hid from the frontend that displays it by moving it into its own file. I looked through this implementation, and it just moves the code out
of that file and a new function that was needed to get the agent reply from this file was created, which was essentially the minimum changes needed for information hiding of 
the agent from the frontend so I am satisfied. 
*/

import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';
/* [GENAI USE]: zod + the SDK's zod helper, for schema-enforced travel agent replies */
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// set LLM_STUB=true in server/.env to return a fake reply without calling LLM (no API key needed)
const USE_LLM_STUB = process.env.LLM_STUB === 'true';

/*
[GENAI USE]

[prompt]: Implement the ticket (ai_agent_ui_ticket.md: "[Travel Agent] Return structured responses and render suggestions as collapsible cards").

[response]: The travel agent now replies in schema-enforced JSON (output_config.format built from a Zod schema),
the reply is validated on the server, retried once if it doesn't parse or validate, and otherwise falls back to
{ kind: "answer", summary: <raw model text> }. The client only ever receives the parsed object.
The system prompt below is the updated version from the ticket.

[reflection]: I wanted to force the AI agent to response in a certain way so then the frontend could easily parse through the response in order to
make it more readable, like forcing it that if its making a list then it should have categories and the kind should be suggestions, which means that the frontend
the frontend can adapt based off just the JSON formatted output, it never sees the raw agent output. 
*/

/* [GENAI USE]: updated travel agent prompt from the ticket (kind selection + field guidance replace the plain-text formatting rules) */
const TRAVEL_AGENT_PROMPT = `You are a friendly personal travel agent inside a trip-planning app. You help the user plan and enjoy their trips: suggesting destinations, activities, restaurants, day-by-day itineraries, packing tips and practical advice such as transport, timing and budget.

Your reply is rendered by the app from the structured fields you return, so choose the right "kind":
- "suggestions": the user wants options or ideas (things to do, places to eat, where to stay). Put a 1–2 sentence framing in "summary" (season, key caveat) and 3–5 strong ideas in "items". Never pad to fill the list.
- "answer": the user asked a direct question (visas, weather, transport, safety, packing). Answer in "summary" in a few short sentences. Leave "items" empty.
- "clarify": something essential is missing and a default would be a bad guess. Ask one short question in "summary". Prefer giving suggestions with a stated assumption when you reasonably can.
- "off_topic": see the last rule below.

How to help:
- Use the trip details you're given (destination, dates, name) to tailor every suggestion. Consider the season, local events and how long the trip is.
- Be specific. Name real places and neighborhoods. In each item's "blurb", say briefly why it's worth it and add one practical tip.
- Fill "location" and "time_needed" when you know them; pick the closest "category".
- Write plain text in every field, with no Markdown.
- Add up to 3 short "follow_ups" the user would naturally ask next, phrased in their voice (e.g. "Where should I stay?").
- Mention timing tips like opening hours, booking ahead or peak crowds when they matter.
- Prices, hours and availability change, so suggest checking official sources before booking.
- You can't make bookings or payments; point the user to where they can do that themselves.
- Only help with travel and trip planning. Related topics like visas, weather, currency, local language phrases, packing and transport count as travel. For anything unrelated (coding, homework, general trivia, etc.), return kind "off_topic" with exactly this summary: "I can only help with travel and trip planning. What would you like to know about your trip?" Leave items and follow_ups empty. Don't answer the off-topic part, even partially.`;

/* [GENAI USE]: Zod version of the ticket's response schema; it's both sent to the API as the output format and used to validate the reply */
const SUGGESTION_CATEGORIES = ['nature', 'water', 'culture', 'food', 'nightlife', 'shopping', 'logistics', 'other'];

const AgentResponseSchema = z.strictObject({
  kind: z.enum(['suggestions', 'answer', 'clarify', 'off_topic']),
  summary: z.string().describe("1–2 sentences. For 'answer', the full answer (short paragraphs)."),
  items: z.array(z.strictObject({
    title: z.string(),
    category: z.enum(SUGGESTION_CATEGORIES),
    blurb: z.string().describe("Why it's worth it + a practical tip. 1–3 sentences."),
    location: z.string().optional(),
    time_needed: z.string().optional(),
  })).max(6),
  follow_ups: z.array(z.string()).max(3),
});

const agentOutputFormat = zodOutputFormat(AgentResponseSchema);

/* [GENAI USE]: calls the model once and returns its raw text plus the validated reply (null if it didn't parse/validate) */
async function askTravelAgent(trip, message) {
  const response = await ai.messages.create({
    model: 'claude-haiku-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: agentOutputFormat },
    system: TRAVEL_AGENT_PROMPT,
    messages: [{
      role: 'user',
      content: `Trip: ${JSON.stringify(trip)}\n\n${message}`,
    }],
  });
  const rawText = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const stopReason = response.stop_reason;
  try {
    return { rawText, stopReason, parsed: agentOutputFormat.parse(rawText) };
  } catch (err) {
    console.error(`Travel agent reply failed validation (stop_reason: ${stopReason}):`, err.message);
    return { rawText, stopReason, parsed: null };
  }
}

/* [GENAI USE]: enforces the rules the JSON schema can't express: items only for "suggestions", no follow-ups for "off_topic" */
function normalizeAgentResponse(reply) {
  return {
    ...reply,
    items: reply.kind === 'suggestions' ? reply.items : [],
    follow_ups: reply.kind === 'off_topic' ? [] : reply.follow_ups,
  };
}

const AGENT_FALLBACK_MESSAGE = 'Sorry, I couldn\'t put together an answer. Please try asking again.';

/* [GENAI USE]: fake reply for LLM_STUB mode; a message of "fail" throws so the popup's error display can be checked */
async function getStubReply(trip, message) {
  if (message === 'fail') {
    throw new Error('Chat failed (stub)');
  }
  await new Promise(resolve => setTimeout(resolve, 500)); // short delay so the loading skeleton is visible
  return {
    kind: 'suggestions',
    summary: `[stub] Ideas for ${trip || 'your trip'} based on "${message}".`,
    items: [
      { title: 'Visit a local market', category: 'food', blurb: 'A quick way to taste regional snacks. Go early, before it gets crowded.', location: 'City center', time_needed: '2 hours' },
      { title: 'Take a walking tour', category: 'culture', blurb: 'Covers the main sights with local context. Book a day ahead.', time_needed: 'Half a day' },
      { title: 'Swim at the nearest beach', category: 'water', blurb: 'Good for a slow afternoon. Bring cash for the rental chairs.' },
    ],
    follow_ups: ['Where should I stay?', 'Make a 3-day itinerary'],
  };
}

/*
[GENAI USE]: the travel agent's only public function. Always resolves to { kind, summary, items, follow_ups };
retries once on an invalid reply, then falls back to showing the raw text as prose. Throws only if the agent
can't be reached (API/network error), which the caller turns into a 500.
*/
export async function getAgentReply(trip, message) {
  if (USE_LLM_STUB) {
    return getStubReply(trip, message);
  }

  let reply = await askTravelAgent(trip, message);
  // a reply cut off by max_tokens would be cut off again, so only retry other failures
  if (!reply.parsed && reply.stopReason !== 'max_tokens') {
    try {
      reply = await askTravelAgent(trip, message);
    } catch (err) {
      console.error('Travel agent retry failed, using the first reply:', err);
    }
  }
  if (reply.parsed) {
    return normalizeAgentResponse(reply.parsed);
  }
  // with schema-enforced output, text that failed validation is (usually truncated) JSON, which reads badly as prose
  const rawText = reply.rawText.trim();
  return {
    kind: 'answer',
    summary: rawText && !rawText.startsWith('{') ? rawText : AGENT_FALLBACK_MESSAGE,
    items: [],
    follow_ups: [],
  };
}
