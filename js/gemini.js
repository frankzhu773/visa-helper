// Gemini 2.5 Flash API wrapper for document analysis
(function() {
    var API_KEY = 'AIzaSyAAKzZvkdm5GQwSjAFMwQVwf7-ytZsyiQ0';
    var MODEL = 'gemini-2.5-flash';
    var ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent?key=' + API_KEY;

    // Convert data URL to base64 and mime type
    function parseDataUrl(dataUrl) {
        var match = dataUrl.match(/^data:(.*?);base64,(.*)$/);
        if (!match) throw new Error('Invalid data URL');
        return { mimeType: match[1], base64: match[2] };
    }

    // Send image to Gemini and get structured JSON response
    async function analyzeDocument(dataUrl, prompt) {
        var parsed = parseDataUrl(dataUrl);

        var body = {
            contents: [{
                parts: [
                    {
                        inlineData: {
                            mimeType: parsed.mimeType,
                            data: parsed.base64
                        }
                    },
                    { text: prompt }
                ]
            }],
            generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 1024
            }
        };

        var response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            var errText = await response.text();
            throw new Error('Gemini API error: ' + response.status + ' ' + errText);
        }

        var result = await response.json();

        // Extract text from response, skipping any "thought" parts
        var text = '';
        var candidate = result.candidates && result.candidates[0];
        if (candidate && candidate.content && candidate.content.parts) {
            for (var i = 0; i < candidate.content.parts.length; i++) {
                var part = candidate.content.parts[i];
                if (part.thought) continue; // skip thinking parts
                if (part.text) text += part.text;
            }
        }

        if (!text) throw new Error('No response from Gemini');

        // Extract JSON from response (may be wrapped in ```json ... ```)
        var jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
        var jsonStr = jsonMatch ? jsonMatch[1].trim() : text.trim();

        try {
            return JSON.parse(jsonStr);
        } catch (e) {
            console.error('Gemini raw response:', text);
            throw new Error('Could not parse Gemini response as JSON');
        }
    }

    window.Gemini = { analyzeDocument: analyzeDocument };
})();
