const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Health check route
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Module imports
const SmartRouter = require('../router/smartRouter');
const Cache = require('../modules/cache/cache');
const SemanticSearch = require('../modules/semantic/semanticSearch');
const SessionManager = require('../modules/session/sessionManager');
const LLMBase = require('../modules/llm/LLMBase');
const FAQManager = require('../modules/faq/faqManager');

// Initialize modules
const smartRouter = new SmartRouter();
const cache = new Cache();
const semanticSearch = new SemanticSearch();
const sessionManager = new SessionManager();
const llm = new LLMBase(); // Replace with actual implementation later
const faqManager = new FAQManager();

const isText = (value) => typeof value === 'string' && value.trim() !== '';

// Placeholder chat endpoint
app.post('/chat', async (req, res) => {
  const { message, sessionId, campaignId } = req.body || {};
  if (!isText(message)) {
    return res.status(400).json({ error: 'Message must be non-empty text' });
  }
  let session = sessionManager.getSession(sessionId);
  if (!session) {
    return res.status(400).json({ error: 'Invalid session' });
  }
  const tenantId = session.userId; // For demo, assume userId is tenantId; adjust as needed
  // 1. Exact FAQ match
  const faqs = faqManager.getFAQs({ tenantId, campaignId });
  const faqMatch = faqs.find(f => f.question.toLowerCase() === message.toLowerCase());
  if (faqMatch) {
    return res.json({ reply: faqMatch.answer });
  }
  // 2. Semantic search
  let semanticResult = null;
  try {
    semanticResult = await semanticSearch.search(message, { tenantId, campaignId });
  } catch (err) {
    // The embedding service is optional, so carry on to the fallback reply
    console.warn(`Semantic search unavailable: ${err.message}`);
  }
  if (semanticResult) {
    return res.json({ reply: semanticResult.answer, semanticScore: semanticResult.score });
  }
  // 3. Fallback: use campaign scripts or product info
  const scripts = faqManager.getScripts({ tenantId, campaignId });
  const product = faqManager.getProduct({ tenantId, campaignId });
  let reply = scripts.coldCall || `I'm here to help you with ${product.name || 'our product'}!`;
  res.json({ reply });
});

// Placeholder session creation endpoint
app.post('/session', (req, res) => {
  const { userId, role } = req.body;
  const sessionId = sessionManager.createSession(userId, role);
  res.json({ sessionId });
});

// FAQ CRUD endpoints
app.post('/faq', (req, res) => {
  const { tenantId, roleId, campaignId, question, answer } = req.body || {};
  if (!tenantId || !roleId || !question || !answer) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!isText(question) || !isText(answer)) {
    return res.status(400).json({ error: 'Question and answer must be non-empty text' });
  }
  const faq = faqManager.addFAQ({ tenantId, campaignId, question, answer });
  res.json(faq);
});

app.get('/faq', (req, res) => {
  const { tenantId, roleId, campaignId } = req.query;
  if (!tenantId || !roleId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const faqs = faqManager.getFAQs({ tenantId, roleId, campaignId });
  res.json(faqs);
});

app.put('/faq/:id', (req, res) => {
  const { tenantId, campaignId, question, answer } = req.body || {};
  if (!tenantId) return res.status(400).json({ error: 'Missing required fields' });
  if ([question, answer].some(value => value !== undefined && !isText(value))) {
    return res.status(400).json({ error: 'Question and answer must be non-empty text' });
  }
  const updated = faqManager.updateFAQ(Number(req.params.id), { tenantId, campaignId, question, answer });
  if (!updated) return res.status(404).json({ error: 'FAQ not found' });
  res.json(updated);
});

app.delete('/faq/:id', (req, res) => {
  const { tenantId } = req.query;
  if (!tenantId) return res.status(400).json({ error: 'Missing required fields' });
  const deleted = faqManager.deleteFAQ(Number(req.params.id), { tenantId });
  if (!deleted) return res.status(404).json({ error: 'FAQ not found' });
  res.json({ success: true });
});

// Only listen when run directly, so tests can load the app on their own port
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
