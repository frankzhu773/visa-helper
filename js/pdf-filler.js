// PDF Filler - draws text onto the flat PDF at exact field coordinates
// Uses pdf-lib loaded from CDN

// Page size: 595.32 x 841.92 (A4)
// Coordinates: y values are in top-left system (as from pdftotext -bbox)
// Conversion to pdf-lib bottom-left: pdfY = 841.92 - topLeftY

const PAGE_HEIGHT = 841.92;

function flipY(topY) {
    return PAGE_HEIGHT - topY;
}

// Field positions calculated from pdftotext -bbox output.
// y = label_yMax + 10 to place text baseline just below the label text.
// For 9pt Helvetica, ascent ≈ 6.5pt, so text top ≈ y - 6.5.
const FIELD_POSITIONS = {
    // Page 0 (PDF page 1)
    // "1. Surname" label yMax=361.85, next field at 376.85
    surname:          { page: 0, x: 62,  y: 372, maxWidth: 360 },
    // "2. Surname at birth" label yMax=387.89, next at 402.89
    surnameAtBirth:   { page: 0, x: 62,  y: 398, maxWidth: 360 },
    // "3. First name(s)" label yMax=413.93, next at 428.81
    firstName:        { page: 0, x: 62,  y: 424, maxWidth: 360 },
    // "Date of birth (day-month-year):" label yMax=454.37
    dob:              { page: 0, x: 62,  y: 464, maxWidth: 125 },
    // "5. Place of birth:" label yMax=439.85, next "6." at 451.37
    placeOfBirth:     { page: 0, x: 195, y: 447, maxWidth: 135 },
    // "6. Country of birth:" label yMax=462.41
    countryOfBirth:   { page: 0, x: 195, y: 472, maxWidth: 135 },
    // "7.Current nationality:" label yMax=454.37, next at 465.79
    nationality:      { page: 0, x: 338, y: 462, maxWidth: 88 },
    // "Nationality at birth, if different:" label yMax=491.35
    nationalityBirth: { page: 0, x: 338, y: 499, maxWidth: 88 },
    // "Other nationalities:" label yMax=528.31
    otherNat:         { page: 0, x: 338, y: 536, maxWidth: 88 },
    // "8. Sex:" checkboxes: □ Male at x=62.4, □ Female at x=96.7, y=570.8-581.8
    sex:              { page: 0, type: 'checkbox', options: {
                            'Male':   { x: 63.5, y: 580 },
                            'Female': { x: 97.8, y: 580 }
                        }},
    // "9. Civil status:" checkboxes
    civilStatus:      { page: 0, type: 'checkbox', options: {
                            'Single':                   { x: 196.2, y: 580 },
                            'Married':                  { x: 234.3, y: 580 },
                            'Registered Partnership':   { x: 282, y: 580 },
                            'Separated':                { x: 395.8, y: 580 },
                            'Divorced':                 { x: 244.3, y: 595 },
                            'Widow(er)':                { x: 295.7, y: 595 },
                            'Other':                    { x: 355, y: 595 }
                        }},
    // "10. Parental authority..." label yMax=670.78
    parentalAuth:     { page: 0, x: 62,  y: 679, maxWidth: 360 },
    // "11. National identity number" label yMax=694.54
    nationalId:       { page: 0, x: 62,  y: 703, maxWidth: 360 },
    // "12. Type of travel document:" checkboxes on page 1 (PDF page 2)
    docType:          { page: 1, type: 'checkbox', options: {
                            'Ordinary passport':    { x: 63.5, y: 75 },
                            'Diplomatic passport':  { x: 155.6, y: 75 },
                            'Service passport':     { x: 256.8, y: 75 },
                            'Official passport':    { x: 341.6, y: 75 },
                            'Special passport':     { x: 63.5, y: 89.5 }
                        }},

    // Page 1 (PDF page 2) - Fields 13-16 share one row
    // "13. Number of travel document" label yMax=151.94
    docNumber:        { page: 1, x: 62,  y: 157, maxWidth: 85 },
    // "14. Date of issue:" label yMax=137.54
    docIssueDate:     { page: 1, x: 154, y: 157, maxWidth: 100 },
    // "15. Valid until:" label yMax=137.54
    docValidUntil:    { page: 1, x: 261, y: 157, maxWidth: 84 },
    // "16. Issued by (country):" label yMax=151.94
    docIssuedBy:      { page: 1, x: 352, y: 157, maxWidth: 75 },

    // Field 17: EU family member
    euSurname:        { page: 1, x: 62,  y: 215, maxWidth: 150 },
    euFirstName:      { page: 1, x: 261, y: 215, maxWidth: 160 },
    euDob:            { page: 1, x: 62,  y: 255, maxWidth: 90 },
    euNationality:    { page: 1, x: 195, y: 255, maxWidth: 90 },
    euDocNumber:      { page: 1, x: 327, y: 255, maxWidth: 95 },

    // Field 18
    euRelationship:   { page: 1, x: 62,  y: 310, maxWidth: 360 },

    // "19. Home address" label yMax≈336
    homeAddress:      { page: 1, x: 62,  y: 345, maxWidth: 260 },
    telephone:        { page: 1, x: 350, y: 345, maxWidth: 75 },

    // "20. Residence in country other than..." checkboxes
    residenceNo:      { page: 1, type: 'checkbox', options: { 'yes': { x: 63.5, y: 382 } }},
    residenceYes:     { page: 1, type: 'checkbox', options: { 'yes': { x: 63.5, y: 397 } }},
    residencePermitType: { page: 1, x: 236, y: 394, maxWidth: 52 },
    residencePermitNo:   { page: 1, x: 308, y: 394, maxWidth: 68 },
    residenceValidUntil: { page: 1, x: 88,  y: 409, maxWidth: 94 },

    // "*21. Current occupation" label yMax≈436
    occupation:       { page: 1, x: 62,  y: 444, maxWidth: 360 },

    // "*22. Employer" label yMax≈477
    employer:         { page: 1, x: 62,  y: 483, maxWidth: 360 },

    // "23. Purpose(s) of the journey" checkboxes
    purposeTourism:   { page: 1, type: 'checkbox', options: { 'yes': { x: 63.5, y: 520 } }},
    purposeBusiness:  { page: 1, type: 'checkbox', options: { 'yes': { x: 111.4, y: 520 } }},
    purposeVisiting:  { page: 1, type: 'checkbox', options: { 'yes': { x: 161.5, y: 520 } }},
    purposeCultural:  { page: 1, type: 'checkbox', options: { 'yes': { x: 281.4, y: 520 } }},
    purposeSports:    { page: 1, type: 'checkbox', options: { 'yes': { x: 328.3, y: 520 } }},
    purposeOfficial:  { page: 1, type: 'checkbox', options: { 'yes': { x: 368.4, y: 520 } }},
    purposeMedical:   { page: 1, type: 'checkbox', options: { 'yes': { x: 83.9, y: 535 } }},
    purposeStudy:     { page: 1, type: 'checkbox', options: { 'yes': { x: 168.4, y: 535 } }},
    purposeTransit:   { page: 1, type: 'checkbox', options: { 'yes': { x: 205.3, y: 535 } }},
    purposeOther:     { page: 1, type: 'checkbox', options: { 'yes': { x: 280.3, y: 535 } }},
    purposeOtherText: { page: 1, x: 390, y: 535, maxWidth: 40 },

    // "24. Additional information on purpose"
    purposeDetails:   { page: 1, x: 62,  y: 575, maxWidth: 360 },

    // "25. Member State of main destination"
    mainDestination:  { page: 1, x: 62,  y: 645, maxWidth: 160 },
    // "26. Member State of first entry"
    firstEntry:       { page: 1, x: 261, y: 645, maxWidth: 160 },

    // "27. Number of entries requested" checkboxes
    numEntriesSingle: { page: 1, type: 'checkbox', options: { 'yes': { x: 63.5, y: 700 } }},
    numEntriesTwo:    { page: 1, type: 'checkbox', options: { 'yes': { x: 127.8, y: 700 } }},
    numEntriesMulti:  { page: 1, type: 'checkbox', options: { 'yes': { x: 192, y: 700 } }},

    // "Intended date of arrival/departure"
    arrivalDate:      { page: 1, x: 62,  y: 745, maxWidth: 160 },
    departureDate:    { page: 1, x: 280, y: 745, maxWidth: 140 },
    stayDuration:     { page: 1, x: 62,  y: 763, maxWidth: 100 },

    // Page 2 (PDF page 3)
    // Field 28: Fingerprints checkboxes
    fingerprintsNo:   { page: 2, type: 'checkbox', options: { 'yes': { x: 86.1, y: 91 } }},
    fingerprintsYes:  { page: 2, type: 'checkbox', options: { 'yes': { x: 110.5, y: 91 } }},
    fingerprintsDate: { page: 2, x: 131, y: 113, maxWidth: 65 },
    fingerprintsStickerNo: { page: 2, x: 62, y: 128, maxWidth: 167 },
    entryPermitIssuedBy: { page: 2, x: 107, y: 193, maxWidth: 93 },
    entryPermitFrom:     { page: 2, x: 252, y: 193, maxWidth: 58 },
    entryPermitUntil:    { page: 2, x: 336, y: 193, maxWidth: 60 },
    invitingPerson:   { page: 2, x: 62,  y: 290, maxWidth: 360 },
    hostAddress:      { page: 2, x: 62,  y: 355, maxWidth: 240 },
    hostTelephone:    { page: 2, x: 310, y: 355, maxWidth: 110 },
    invitingCompany:  { page: 2, x: 62,  y: 393, maxWidth: 360 },
    companyContact:   { page: 2, x: 62,  y: 425, maxWidth: 200 },
    companyTelephone: { page: 2, x: 310, y: 425, maxWidth: 110 },
    // Field 32: Cost - applicant checkboxes
    costSelfApplicant:{ page: 2, type: 'checkbox', options: {
                            'yes': { x: 63.5, y: 470 }
                        }},
    costSelfCash:     { page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 515 } }},
    costSelfCheques:  { page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 538 } }},
    costSelfCredit:   { page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 560 } }},
    costSelfAccom:    { page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 583 } }},
    costSelfTransport:{ page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 605 } }},
    costSelfOther:    { page: 2, type: 'checkbox', options: { 'yes': { x: 63.5, y: 628 } }},
    costSelfOtherText:{ page: 2, x: 62,  y: 642, maxWidth: 180 },
    // Field 32: Cost - sponsor checkboxes
    costSponsorYes:   { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 470 } }},
    costSponsorField30:{ page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 507 } }},
    costSponsorField31:{ page: 2, type: 'checkbox', options: { 'yes': { x: 303, y: 522 } }},
    costSponsorOtherRef:{ page: 2, type: 'checkbox', options: { 'yes': { x: 327, y: 522 } }},
    costSponsorOtherRefText:{ page: 2, x: 276, y: 540, maxWidth: 150 },
    costSpCash:       { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 581 } }},
    costSpAccom:      { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 604 } }},
    costSpAllExp:     { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 626 } }},
    costSpTransport:  { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 663 } }},
    costSpOther:      { page: 2, type: 'checkbox', options: { 'yes': { x: 277.3, y: 686 } }},
    costSpOtherText:  { page: 2, x: 276, y: 700, maxWidth: 150 },

    // Page 3 (PDF page 4)
    placeDate:        { page: 3, x: 62,  y: 725, maxWidth: 200 },
};

async function fillPDF(pdfBytes, formData) {
    const { PDFDocument, rgb, StandardFonts } = PDFLib;

    const pdfDoc = await PDFDocument.load(pdfBytes);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const baseFontSize = 9;
    const color = rgb(0, 0, 0.6);
    const pages = pdfDoc.getPages();

    for (var key in formData) {
        var value = formData[key];
        if (!value || !FIELD_POSITIONS[key]) continue;

        var pos = FIELD_POSITIONS[key];

        // Handle checkbox fields (draw X in the matching box)
        if (pos.type === 'checkbox') {
            var opt = pos.options[value];
            if (opt) {
                var cbPage = pages[pos.page];
                if (cbPage) {
                    cbPage.drawText('X', {
                        x: opt.x,
                        y: flipY(opt.y),
                        size: 10,
                        font: font,
                        color: color,
                    });
                }
            }
            continue;
        }

        var page = pages[pos.page];
        if (!page) continue;

        var textStr = String(value);
        var size = baseFontSize;

        // Shrink font if text is too wide
        var textWidth = font.widthOfTextAtSize(textStr, size);
        while (textWidth > pos.maxWidth && size > 6) {
            size -= 0.5;
            textWidth = font.widthOfTextAtSize(textStr, size);
        }

        // If still too wide after shrinking, truncate with ellipsis
        if (font.widthOfTextAtSize(textStr, size) > pos.maxWidth) {
            while (textStr.length > 1 && font.widthOfTextAtSize(textStr + '...', size) > pos.maxWidth) {
                textStr = textStr.substring(0, textStr.length - 1);
            }
            textStr = textStr + '...';
        }

        page.drawText(textStr, {
            x: pos.x,
            y: flipY(pos.y),
            size: size,
            font: font,
            color: color,
        });
    }

    return await pdfDoc.save();
}

window.PDFFiller = { fillPDF: fillPDF, FIELD_POSITIONS: FIELD_POSITIONS };
