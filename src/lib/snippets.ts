export function googleFormsScript(webhookUrl: string): string {
  return `const WEBHOOK_URL = '${webhookUrl}';

function onFormSubmit(e) {
  const answers = {};
  e.response.getItemResponses().forEach(function (r) {
    answers[r.getItem().getTitle()] = r.getResponse();
  });
  const payload = {
    response_id: e.response.getId(),
    submitted_at: e.response.getTimestamp().toISOString(),
    answers: answers,
  };
  const email = e.response.getRespondentEmail();
  if (email) payload.email = email;
  UrlFetchApp.fetch(WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
}`
}

export function microsoftFormsBody(webhookUrl: string): string {
  return `POST ${webhookUrl}
Content-Type: application/json

{
  "response_id": "@{triggerOutputs()?['body/resourceData/responseId']}",
  "answers": {
    "Full name": "@{outputs('Get_response_details')?['body/rXXXXXXXX']}",
    "Email": "@{outputs('Get_response_details')?['body/rYYYYYYYY']}",
    "Phone": "@{outputs('Get_response_details')?['body/rZZZZZZZZ']}"
  }
}`
}

export function apiCurlExamples(appUrl: string, keyPrefix: string): { get: string; post: string } {
  return {
    get: `curl -H "Authorization: Bearer ${keyPrefix}..." \\
  "${appUrl}/api/v1/leads?from=2026-09-01&to=2026-09-21&format=xlsx" -o leads.xlsx`,
    post: `curl -X POST -H "Authorization: Bearer ${keyPrefix}..." -H "Content-Type: application/json" \\
  -d '{"name":"Ravi","email":"ravi@example.com","source":"Billing app"}' \\
  ${appUrl}/api/v1/leads`,
  }
}
