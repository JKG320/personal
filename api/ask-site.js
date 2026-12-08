import {body, fail, json, method} from '../server/http.js';
import {askOpenAI, guideAnswer, parseConversation, publicChatSources, reserveAIAnswer} from '../server/site-chat.js';

export default async function handler(req, res) {
  try {
    method(req, ['POST']);
    const expectedOrigin = (process.env.VERCEL ? 'https://' : 'http://') + req.headers.host;
    if (req.headers.origin !== expectedOrigin || req.headers['sec-fetch-site'] === 'cross-site') {
      return json(res, 403, {error: 'Open REV 000 to use the site chat.'});
    }
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return json(res, 415, {error: 'Questions must be sent as JSON.'});
    }
    const conversation = parseConversation(await body(req, 18_000));
    const sources = await publicChatSources();
    const answerWithGuide = notice => json(res, 200, {
      answer: guideAnswer(conversation, sources), mode: 'guide', ...(notice && {notice}),
    });
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) return answerWithGuide();

    try {
      if (!(await reserveAIAnswer(req, key))) {
        return answerWithGuide('AI chat is at its limit for now. Here’s the site guide.');
      }
      const answer = await askOpenAI(conversation, sources, key);
      return json(res, 200, {answer, mode: 'ai'});
    } catch (error) {
      console.warn('REV 000 chat used the site guide:', error.name);
      return answerWithGuide('AI chat is temporarily unavailable. Here’s the site guide.');
    }
  } catch (error) {
    if (error.status) return fail(res, error);
    return json(res, 500, {error: 'The site guide could not load. Please try again.'});
  }
}
