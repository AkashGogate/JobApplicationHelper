const crypto = require('crypto');

function generateDeterministicHash(rawCompany, rawRole) {
  if (!rawCompany || !rawRole) {
    throw new Error('Deduplication requires non-null company and role strings.');
  }

  let c = rawCompany.toLowerCase();
  c = c.replace(/[.,\-_()\//]/g, ' ');
  c = c.replace(/\b(co|inc|llc|corp|corporation|ltd|limited|labs|technologies|systems|software|solutions)\b/g, '');
  c = c.replace(/\s+/g, '').trim();

  let r = rawRole.toLowerCase();
  r = r.replace(/[.,\-_()\//]/g, ' ');
  r = r.replace(/\b(swe|software engineer|software developer|programmer|fullstack developer|backend engineer|frontend engineer)\b/g, 'software_engineer');
  r = r.replace(/\b(ml|machine learning|deep learning|computer vision|nlp|ai engineer|artificial intelligence)\b/g, 'machine_learning');
  r = r.replace(/\b(compbio|computational biology|bioinformatics|genomics|algorithmic genomics)\b/g, 'computational_biology');
  r = r.replace(/\b(healthtech|digital health|clinical software|biomedical engineer)\b/g, 'health_tech');
  r = r.replace(/\b(intern|internship|co-op|coop|summer|undergrad|graduate|2027|2026|university)\b/g, '');
  r = r.replace(/\s+/g, '').trim();

  return crypto.createHash('md5').update(`${c}:${r}`).digest('hex');
}

module.exports = { generateDeterministicHash };
