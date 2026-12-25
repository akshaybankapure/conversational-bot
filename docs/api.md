# Conversational Bot API Documentation

## Endpoints

### POST /session
Create a new session for a user and role.

**Request Body:**
```
{
  "userId": "string",
  "role": "string"
}
```

**Response:**
```
{
  "sessionId": "string"
}
```

---

### POST /chat
Send a message to the bot within a session.

**Request Body:**
```
{
  "userId": "string",
  "role": "string",
  "message": "string",
  "sessionId": "string",
  "campaignId": "string (optional)"
}
```

`message` must be non-empty text and `sessionId` must come from `POST /session`, otherwise the response is a 400.

**Response:**
```
{
  "reply": "string",
  "semanticScore": 0.93
}
```

An exact FAQ match is answered first, then the closest FAQ found by semantic search. `semanticScore` is only present for a semantic match. If nothing matches, or the embedding service is unavailable, the reply is the campaign's opening script, or a general greeting when there is none.

Semantic search needs a Hugging Face token in the `HF_API_TOKEN` environment variable. Without it, only exact matches and the fallback reply are used.

---

### GET /faq
List a tenant's FAQs.

**Query parameters:** `tenantId` and `roleId` (required), `campaignId` (optional).

Without `campaignId`, all of the tenant's FAQs are returned. With it, the response holds that campaign's FAQs plus the tenant's FAQs that belong to no campaign.

**Response:**
```
[
  { "id": 1, "question": "string", "answer": "string", "campaignId": "string or null" }
]
```

---

### POST /faq
Add an FAQ. Leave out `campaignId` for an FAQ that applies to all of the tenant's campaigns.

**Request Body:**
```
{
  "tenantId": "string",
  "roleId": "string",
  "campaignId": "string (optional)",
  "question": "string",
  "answer": "string"
}
```

**Response:** the new FAQ, in the same form as in `GET /faq`.

---

### PUT /faq/:id
Update an FAQ. `tenantId` is required. `question`, `answer` and `campaignId` are optional, and only the ones sent are changed. An empty `campaignId` removes the FAQ from its campaign.

**Response:** the updated FAQ, or a 404 if the tenant has no FAQ with that id.

---

### DELETE /faq/:id
Delete an FAQ. `tenantId` is required as a query parameter.

**Response:** `{ "success": true }`, or a 404 if the tenant has no FAQ with that id.

---

### GET /health
Health check endpoint.

**Response:**
```
{
  "status": "ok"
}
```

---

## Notes
- All endpoints require valid session and role information.
- FAQ changes are kept in memory and are lost when the server restarts.
- Future endpoints will include cache inspection and analytics.
- Authentication/session tokens may be required for production deployments.
