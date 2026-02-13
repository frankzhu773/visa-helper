// OCR module - Google Cloud Vision API

var VISION_API_KEY = 'AIzaSyAkNBMmSDP76bDLRjtXFjYiumW2LkUSZ_g';
var VISION_API_URL = 'https://vision.googleapis.com/v1/images:annotate?key=' + VISION_API_KEY;

// Send image to Google Cloud Vision API, return detected text
async function performOCR(imageSource, onProgress) {
    if (onProgress) onProgress({ status: 'recognizing text', progress: 0.1 });
    console.log('[OCR] Sending image to Vision API...');

    // Convert image source to base64 via canvas
    var canvas = await new Promise(function(resolve) {
        var img = new Image();
        img.onload = function() {
            var c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext('2d').drawImage(img, 0, 0);
            resolve(c);
        };
        img.src = imageSource;
    });

    var base64Data = canvas.toDataURL('image/jpeg', 0.9).replace(/^data:image\/[^;]+;base64,/, '');

    var response = await fetch(VISION_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            requests: [{
                image: { content: base64Data },
                features: [{ type: 'TEXT_DETECTION' }]
            }]
        })
    });

    if (!response.ok) {
        var errText = await response.text();
        console.error('[OCR] Vision API error:', errText);
        throw new Error('Vision API error: ' + response.status);
    }

    var result = await response.json();
    if (result.responses[0].error) {
        throw new Error('Vision API: ' + result.responses[0].error.message);
    }

    var text = '';
    if (result.responses[0].textAnnotations && result.responses[0].textAnnotations.length > 0) {
        text = result.responses[0].textAnnotations[0].description;
    }

    console.log('[OCR] Detected text:\n', text);
    if (onProgress) onProgress({ status: 'recognizing text', progress: 1.0 });
    return text;
}

window.OCR = { performOCR: performOCR };
