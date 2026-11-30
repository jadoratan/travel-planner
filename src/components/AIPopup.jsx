import { apiFetch } from '../api';
import { useEffect, useRef, useState } from 'react';
import './ManualEntryPopup.css';
import './AIPopup.css';
/* [GENAI USE]: structured reply components (see the [GENAI USE] notes in AgentResponse.jsx) */
import AgentResponse, { AgentResponseSkeleton } from './AgentResponse';

/*
[GENAI USE]

[prompt]: Implement the ticket (ai_agent_ui_ticket.md: "[Travel Agent] Return structured responses and render suggestions as collapsible cards").

[response]: The popup now keeps the agent's parsed reply object instead of a text string and renders it with
<AgentResponse>, shows a 3-card skeleton while waiting, and lets a follow-up chip fill the question box and
submit it. The fixed-height scroll box is gone; the popup itself scrolls when it gets taller than the screen.
A request counter drops replies that arrive after a newer question was asked or the popup was closed.

[reflection]:
*/

export default function AIPopup({
    isOpen,
    onClose,
    onSaved,
    title,
    endpoint = '/chat',
    extraData = {}, // fields to send that aren't in the form, like { trip }
}){

  /* [GENAI USE]: reply ({ id, data }), loading flag and refs for follow-up submission / stale-reply checks */
  const [agentResponse, setAgentResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const formRef = useRef(null);
  const messageRef = useRef(null);
  const requestIdRef = useRef(0);

  //useRef helps close the <dialog> / popup modal which is hidden initially
  const popupRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const popup = popupRef.current;

    if (!popup) { return; }

    if (isOpen) {
      popup.showModal();
    }
    else {
      popup.close();
    }

  }, [isOpen]); //useEffect() runs when isOpen changes


    /* [GENAI USE]: submit stores the parsed reply object; replies from an older request are ignored */
    const handleSubmit = async (e) => {
        e.preventDefault(); //prevents the whole app from reloading on submit

        const form = e.currentTarget;
        const values = Object.fromEntries(new FormData(form).entries());
        const requestId = ++requestIdRef.current;
        setError('');
        setAgentResponse(null);
        setLoading(true);

        try {
            const response = await apiFetch(endpoint, {
                method: 'POST',
                body: JSON.stringify({ ...values, ...extraData }),
            });

            if (!response.ok) {
                throw new Error(`Request failed with status ${response.status}`);
            }

            const reply = await response.json();
            if (requestId !== requestIdRef.current) { return; }
            setAgentResponse({ id: requestId, data: reply });

        } catch (submitError) {
            if (requestId !== requestIdRef.current) { return; }
            setError(submitError instanceof Error ? submitError.message : 'Unable to send message.');
        } finally {
            if (requestId === requestIdRef.current) { setLoading(false); }
        }

    };

    /* [GENAI USE]: a follow-up chip becomes the next question and is submitted right away; focus moves to the question box
       (the clicked chip is about to disappear) and the popup scrolls back up so the new question and reply are in view */
    const askFollowUp = (question) => {
      if (!messageRef.current || !formRef.current) { return; }
      messageRef.current.value = question;
      messageRef.current.focus();
      formRef.current.requestSubmit();
      if (popupRef.current) { popupRef.current.scrollTop = 0; }
    };

    /* [GENAI USE]: closing also cancels any reply still in flight */
    const closePopup = () => {
      requestIdRef.current++;
      setAgentResponse(null);
      setLoading(false);
      setError('');
      onClose();
    }


  /* [GENAI USE]: skeleton while loading, structured reply once it arrives; Escape now clears the popup like Close does */
  return (
    <dialog
      ref={popupRef}
      onClose={closePopup}
      className = "popup popup--wide"
    >
      <h2 id = "popup-title" className = "popup-title">Chat with Your Personal Travel Agent for Suggestions</h2>
      <form ref={formRef} className = "popup-form" onSubmit={handleSubmit}>

        <input name = "trip" placeholder="your trip destination..." aria-label="Trip destination"/>
        <input ref={messageRef} name = "message" placeholder="your question here..." aria-label="Your question"/>

        <div aria-live="polite">
          {loading && <AgentResponseSkeleton/>}
          {!loading && agentResponse && (
            <AgentResponse key={agentResponse.id} response={agentResponse.data} onFollowUp={askFollowUp}/>
          )}
        </div>

        <button type="submit" className="popup-button" disabled={loading}>Ask!</button>
        {error && <p className="popup-error" role="alert">{error}</p>}
        <div></div>
        <button type="reset" onClick={closePopup} className="popup-button popup-button--secondary">Close</button>
      </form>
    </dialog>
  );

}
