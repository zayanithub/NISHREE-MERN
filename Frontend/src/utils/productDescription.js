const nonProductCopyPattern = /\b(?:price|shipping|delivery|dispatch(?:ed)?|wholesale|reseller|offer|book(?:ing)?|available|availability|stock|open orders?|ready to ship|ready to dispatch|quantities?)\b|₹|விலை|\b(?:rs\.?|inr)\s*\d/i;
const promotionalLinePattern = /^(?:new\s*(?:&|and)\s*latest arrivals?|perfect catalogue for gift purpose|a perfect blend of royal elegance|special love edition|try it,\s*wear it,\s*love it|wrapped in tradition\b|a truly elegant saree\b|simple look,\s*stunning elegance!?|one couple\s*[•-]|two hearts\s*[•-])/i;
const genericQualityLinePattern = /^(?:premium quality|super premium quality|first quality(?: material| thread used)?|box quality|guaranteed quality|no compromise in quality|100% quality(?: and softness)?|good quality and regular saree)\s*[.!]*$/i;

export function cleanProductDescription(description) {
  return String(description ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line
      && !nonProductCopyPattern.test(line)
      && !promotionalLinePattern.test(line)
      && !genericQualityLinePattern.test(line))
    .join('\n');
}
