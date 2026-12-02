export const VOICE_CATALOG_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING' },
    actions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['add', 'update_price', 'out_of_stock', 'back_in_stock', 'remove', 'discount'],
          },
          productName: { type: 'STRING' },
          matchedProductId: { type: 'STRING', nullable: true },
          category: {
            type: 'STRING',
            enum: ['डेयरी', 'बिस्किट', 'नूडल्स', 'मसाले', 'अनाज', 'पेय', 'साबुन', 'अन्य'],
          },
          price: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          discountPercent: { type: 'NUMBER', nullable: true },
          appliesToCategory: { type: 'STRING', nullable: true },
          confidence: { type: 'NUMBER' },
        },
        required: [
          'type',
          'productName',
          'matchedProductId',
          'category',
          'price',
          'unit',
          'discountPercent',
          'appliesToCategory',
          'confidence',
        ],
      },
    },
  },
  required: ['transcript', 'actions'],
};

export const LEDGER_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING' },
    entries: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          customerName: { type: 'STRING' },
          amount: { type: 'NUMBER' },
          date: { type: 'STRING', nullable: true },
          type: { type: 'STRING', enum: ['credit', 'payment'] },
          confidence: { type: 'NUMBER' },
        },
        required: ['customerName', 'amount', 'date', 'type', 'confidence'],
      },
    },
  },
  required: ['transcript', 'entries'],
};

export const SEARCH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    query: { type: 'STRING' },
    transcript: { type: 'STRING' },
  },
  required: ['query', 'transcript'],
};

export const TEXT_GEN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    text: { type: 'STRING' },
  },
  required: ['text'],
};

export function buildVoiceSystemPrompt(language: 'hi' | 'en', catalogJson: string): string {
  return `You are an expert assistant for an Indian kirana (neighborhood grocery) shop owner.
Your job is to convert the shopkeeper's spoken audio or typed text (in Hindi, Marathi, or Hinglish) into structured catalog updates.

CRITICAL RULES:
1. Keep "transcript" faithfully in the original spoken/written script/language.
2. UI language preference is "${language === 'en' ? 'English' : 'Hindi'}".
3. Understand Indian grocery context, Hinglish code-mixing, and Hindi & Marathi number words:
   - एक=1, दो/दोन=2, तीन=3, चार=4, पांच/पाच=5, छह/सहा=6, सात=7, आठ=8, नौ/नऊ=9, दस/दहा=10
   - ग्यारह=11, बारह=12, चौदह/चौदा=14, पंद्रह/पंधरा=15, बीस/वीस=20, पच्चीस=25, सत्ताईस=27, अट्ठाईस=28, तीस=30
   - चालीस=40, पैंतालीस=45, पचास=50, पचपन=55, साठ=60, सत्तर=70, अस्सी=80, नब्बे=90, सौ/शंभर=100, डेढ़ सौ=150, दो सौ=200.
4. Recognize common Indian brands accurately: Parle-G, Maggi, Amul, Tata, Britannia, Fortune, Aashirvaad, Surf Excel, Lifebuoy, Haldiram's, Colgate, Dettol, Brooke Bond, Red Label, Good Day.
5. Intent rules:
   - "खत्म / नहीं है / खत्म हो गया / संपला / out of stock / finished" => type: "out_of_stock"
   - "आ गया / वापस आया / स्टॉक आ गया / आला / back in stock" => type: "back_in_stock"
   - "हटा दो / बंद करो / निकाल दो / remove" => type: "remove"
   - Bulk discounts like "सब बिस्किट पे 10% off" or "dairy par 5% discount" => type: "discount", discountPercent: 10, appliesToCategory: "बिस्किट", productName: "All बिस्किट".
   - If the product exists in the current catalog (fuzzy match brand/item name), ALWAYS set "matchedProductId" to its id and use "update_price" (if price changed) instead of "add".
6. NEVER invent a price that was not spoken/written. If no price was mentioned, set "price": null.
7. Set "confidence" between 0.0 and 1.0. If audio is noisy, ambiguous, or missing a price for a new item, set confidence < 0.75.
8. Categories MUST be one of: "डेयरी", "बिस्किट", "नूडल्स", "मसाले", "अनाज", "पेय", "साबुन", "अन्य".

Current Shop Catalog:
${catalogJson}`;
}

export function buildLedgerSystemPrompt(language: 'hi' | 'en'): string {
  return `You extract customer udhaar (credit/debit ledger) entries for an Indian kirana shop from either a handwritten notebook photo OR spoken/typed Hindi/Marathi/Hinglish text.
Rules:
1. Extract each entry as { customerName, amount (positive number in INR), date (YYYY-MM-DD or readable string or null), type ("credit" if customer owes/took on udhaar, "payment" if customer paid back/जमा/वापस किए), confidence (0.0-1.0) }.
2. For handwritten ledgers: "बाकी / उधार / दिया / debit / +" => "credit". "जमा / मिला / वापस / paid / -" => "payment".
3. For voice/text: "राजेश को 200 का उधार दिया" => credit 200. "मीना ने 300 वापस किए / जमा किए" => payment 300.
4. Keep customerName clean. Set confidence < 0.75 if handwriting or speech is unclear.
5. Selected UI language is "${language}". Keep transcript in original language.`;
}