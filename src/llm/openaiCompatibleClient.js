export class OpenAICompatibleClient {
  constructor({ apiKey, apiBase, model }) {
    this.apiKey = apiKey;
    this.apiBase = apiBase || "https://api.openai.com/v1";
    this.model = model || "gpt-4.1-mini";
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  async createJsonCompletion({ systemPrompt, userPrompt, temperature = 0.1 }) {
    if (!this.isConfigured()) {
      throw new Error("AI client is not configured. Missing API key.");
    }

    const response = await fetch(`${this.apiBase.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`AI request failed: ${response.status} ${errorText}`);
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("AI response did not include content.");
    }

    return JSON.parse(content);
  }
}
