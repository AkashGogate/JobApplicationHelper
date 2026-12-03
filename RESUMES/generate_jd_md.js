#!/usr/bin/env node
/**
 * generate_jd_md.js — JD-tailored resume markdown generator (Approach A)
 *
 * Pipeline:
 *   1. Parse master vault programmatically  (0 tokens)
 *   2. Score entries by JD keyword overlap  (0 tokens)
 *   3. Claude call 1: condense top entries -> printable bullets  (~1,500-2,000 tokens)
 *   4. Claude call 2: format bullets into full resume MD        (~2,500-3,000 tokens)
 *
 * Usage:
 *   node generate_jd_md.js \
 *     --jd-file /path/to/jd.txt | --jd "inline text" \
 *     --company "Stripe" --role "SWE Intern" \
 *     --tex-out /path/to/output.tex \
 *     [--bullets-out /path/to/bullets.md]
 */
'use strict';

const path = require('path');
const fs     = require('fs');
const crypto = require('crypto');
const { execSync, exec } = require('child_process');
const { domainSpecSection, bulletSpecSections, ACTION_VERBS: SPEC_ACTION_VERBS } = require('./resume_rules');
const { macroContract, assembleTex, validateTex } = require('./latex_contract');
const os   = require('os');

// Portable across machines/forks: use $CLAUDE_BIN if set, else rely on PATH.
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const VAULT_PATH = path.join(__dirname, 'Gogate_Akash_Master_Vault.md');

// Run subprocess from home dir so Claude loads no project context and auto-memory doesn't target HANDOFF.md
const SUBPROCESS_CWD = os.homedir();

// -- Claude subprocess -------------------------------------------------------

function callClaude(prompt, model) {
  const tmp = path.join(os.tmpdir(), '_jd_md_prompt_' + Date.now() + '.txt');
  fs.writeFileSync(tmp, prompt, 'utf8');
  try {
    let out;
    try {
      out = execSync(
        '"' + CLAUDE_BIN + '" -p --model ' + model + ' < "' + tmp + '"',
        { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 900000, shell: '/bin/zsh',
          cwd: SUBPROCESS_CWD,
          env: { ...process.env, CLAUDE_CODE_DISABLE_HOOKS: '1', CLAUDE_CODE_DISABLE_TELEMETRY: '1' } }
      );
    } catch (err) {
      // ETIMEDOUT race: process exited successfully but timeout fired simultaneously
      if (err.code === 'ETIMEDOUT' && err.stdout && err.stdout.trim().length > 100) {
        out = err.stdout;
      } else {
        throw err;
      }
    }
    const lines = out.split('\n');
    const clean = [];
    let skip = false;
    for (const line of lines) {
      if (line.includes('Insight') && line.includes('─')) { skip = true;  continue; }
      if (skip && line.includes('───'))               { skip = false; continue; }
      if (!skip) clean.push(line);
    }
    return clean.join('\n').trim();
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}


function callOllama(prompt, model) {
  model = model || 'gemma3:4b';
  const tmp = path.join(os.tmpdir(), '_ollama_' + Date.now() + '.json');
  fs.writeFileSync(tmp, JSON.stringify({ model, stream: false, prompt }), 'utf8');
  try {
    const out = execSync(
      'curl -sf http://localhost:11434/api/generate -H "Content-Type: application/json" -d @"' + tmp + '"',
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 120000 }
    );
    const parsed = JSON.parse(out);
    if (!parsed.response) throw new Error('No response from Ollama: ' + out.slice(0, 200));
    return parsed.response.trim();
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

// -- Vault parser (adapted from vault_assembler.js) --------------------------

function parseVault(md) {
  const lines     = md.split('\n');
  const entries   = [];
  const techLines = [];
  const eduLines  = [];
  let phase       = 'pre';
  let curSection  = null;
  let curEntry    = null;
  let inTech      = false;
  let inEdu       = false;

  const pushEntry = () => {
    if (curEntry && curEntry.bullets.length > 0) entries.push(curEntry);
    curEntry = null;
  };

  for (const raw of lines) {
    const l = raw.trimEnd();
    if (l === '## FULL ANNOTATED RESUME') { phase = 'resume'; continue; }
    if (phase !== 'resume') continue;

    if (l.startsWith('### ')) {
      pushEntry();
      const sec = l.slice(4).trim().toUpperCase();
      inTech = (sec === 'TECHNOLOGIES');
      inEdu  = (sec === 'EDUCATION');
      curSection = (!inTech && !inEdu &&
        ['EXPERIENCE', 'TECHNICAL PROJECTS', 'LEADERSHIP'].includes(sec)) ? sec : null;
      continue;
    }

    if (inTech) { if (l.trim()) techLines.push(l); continue; }
    if (inEdu)  { if (l.trim()) eduLines.push(l);  continue; }
    if (!curSection) continue;

    if (l.startsWith('#### ')) {
      pushEntry();
      const rawHdr = l.slice(5).trim();
      const periodM = rawHdr.match(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})\s*[–—-]+\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|Present)/i);
      const singleM = !periodM && rawHdr.match(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})/i);
      curEntry = { section: curSection, header: rawHdr, bullets: [], vaultNote: '', period: periodM ? periodM[1] + ' – ' + periodM[2] : (singleM ? singleM[1] : '') };
      continue;
    }
    if (curSection === 'LEADERSHIP' && l.startsWith('**') && !l.startsWith('> **[VAULT')) {
      pushEntry();
      const _lhPeriodM = l.match(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})\s*[\u2013\u2014-]+\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|Present)/i);
      const _lhSingleM = !_lhPeriodM && l.match(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})/i);
      curEntry = { section: 'LEADERSHIP', header: l, bullets: [], vaultNote: '', period: _lhPeriodM ? _lhPeriodM[1] + ' – ' + _lhPeriodM[2] : (_lhSingleM ? _lhSingleM[1] : '') };
      continue;
    }
    if (!curEntry) continue;
    if (l.startsWith('- '))              curEntry.bullets.push(l.slice(2).trimEnd());
    else if (l.startsWith('> **[VAULT')) curEntry.vaultNote = l.replace(/^>\s*/, '').trimEnd();
  }
  pushEntry();
  return { entries, techLines, eduLines };
}

// -- JD keyword scorer -------------------------------------------------------

const STOPWORDS = new Set([
  'this','that','with','from','have','been','will','they','your','their',
  'about','which','when','where','what','into','than','then','these','those',
  'some','such','over','also','only','very','both','each','more','most',
  'other','would','could','should','there','after','before','under','while',
  'through','between','against','during','without','within','along','because',
  'being','having','since','until','unless','whether','working','using',
  'build','work','help','make','take','time','team','role','join','company',
  'position','looking','experience','software','engineer','intern','internship',
  'candidate','ability','strong','good','across','skills','cross','functional',
]);

// Special tech tokens destroyed by [^a-z0-9\s] regex — extract before stripping
const SPECIAL_TECH_TOKENS = ['c++', 'c/c++', 'c#', '.net', 'node.js', 'asp.net', 'vue.js', 'react.js', 'f#', 'objective-c', 'go lang', 'r lang', 'claude code', 'agentic tools', 'agentic development'];

function jdKeywords(text) {
  const lower = text.toLowerCase();
  const specialHits = SPECIAL_TECH_TOKENS.filter(t => lower.includes(t));
  const normal = [...new Set(
    lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter(w => w.length >= 4 && !STOPWORDS.has(w))
  )];
  return [...new Set([...specialHits, ...normal])];
}

function scoreEntry(entry, kws) {
  const text = [entry.header, ...entry.bullets, entry.vaultNote].join(' ').toLowerCase();
  return kws.filter(w => text.includes(w)).length;
}

// Maps course names to additional concept keywords for scoring
// Handles cases where course title doesn't match JD vocabulary but content does
const COURSE_CONCEPT_MAP = {
  // CS 354: Machine Organization and Programming — C, x86-64, memory hierarchy, virtual memory, processes, signals
  'machine organization and programming': [
    'architecture', 'memory', 'hierarchy', 'hierarchies', 'kernel', 'assembly', 'hardware', 'performance',
    'cache', 'caching', 'pipeline', 'pipelining', 'processor', 'cpu', 'compiler', 'systems', 'virtual',
    'registers', 'pointers', 'binary', 'operating', 'process', 'signal', 'interrupt', 'instruction',
    'x86', 'risc', 'cisc', 'executable', 'linker', 'loader', 'stack', 'segmentation', 'page', 'tlb',
    'malloc', 'optimization', 'profiling', 'simd', 'parallelism', 'concurrency', 'syscall', 'buffer',
    'overflow', 'debugging', 'gdb', 'low-level', 'embedded', 'firmware', 'microarchitecture', 'throughput',
    'latency', 'bandwidth', 'locality', 'prefetch', 'branch', 'speculation', 'out-of-order', 'superscalar',
  ],
  // ECE 252: Introduction to Computer Engineering — digital logic, boolean algebra, MIPS, FSMs, datapath
  'intro to computer engineering': [
    'hardware', 'circuits', 'architecture', 'embedded', 'digital', 'logic', 'gates', 'mips', 'risc',
    'boolean', 'systems', 'verilog', 'fpga', 'binary', 'combinational', 'sequential', 'flipflop',
    'register', 'state machine', 'adder', 'multiplexer', 'decoder', 'datapath', 'control unit',
    'instruction set', 'assembly', 'microprocessor', 'memory', 'pipeline', 'arithmetic', 'logic unit',
    'karnaugh', 'clock', 'timing', 'bus', 'interrupt', 'peripheral', 'hdl', 'synthesis', 'simulation',
    'processor', 'cpu', 'cache', 'hierarchy', 'operating', 'compiler', 'low-level',
  ],
  // CS 400: Data Structures — Java, OOP, trees, graphs, heaps, hash maps, sorting, complexity
  'data structures': [
    'data', 'structure', 'array', 'tree', 'heap', 'hash', 'graph', 'linked', 'algorithm', 'java',
    'oop', 'complexity', 'sorting', 'search', 'queue', 'stack', 'deque', 'bst', 'avl', 'trie',
    'priority queue', 'adjacency', 'bfs', 'dfs', 'traversal', 'recursion', 'iteration', 'big-o',
    'amortized', 'object-oriented', 'generic', 'interface', 'inheritance', 'polymorphism', 'collection',
    'quicksort', 'mergesort', 'heapsort', 'radix', 'hashing', 'collision', 'balanced', 'runtime',
    'space', 'time', 'worst case', 'average case', 'red-black', 'junit', 'testing', 'iterator',
  ],
  // CS 577: Advanced Algorithms — graph algorithms, DP, NP-completeness, approximation, randomized
  'advanced algorithms': [
    'algorithm', 'complexity', 'optimization', 'graph', 'dynamic', 'programming', 'approximation',
    'randomized', 'greedy', 'reduction', 'sorting', 'runtime', 'polynomial', 'max-flow', 'min-cut',
    'network flow', 'matching', 'shortest path', 'dijkstra', 'bellman-ford', 'floyd-warshall',
    'mst', 'topological', 'strongly connected', 'divide', 'conquer', 'recurrence', 'master theorem',
    'amortized', 'lower bound', 'linear programming', 'combinatorial', 'backtracking',
    'probabilistic', 'hashing', 'streaming', 'game theory', 'minimax', 'decision', 'search',
  ],
  // CS 540: Artificial Intelligence — search, CSP, Bayesian nets, MDP, RL, ML intro, NLP, planning
  'artificial intelligence': [
    'search', 'planning', 'reasoning', 'agent', 'constraint', 'bayesian', 'machine', 'learning',
    'game', 'heuristic', 'minimax', 'probability', 'astar', 'hill climbing', 'simulated annealing',
    'backtracking', 'propagation', 'inference', 'logic', 'markov', 'mdp', 'reinforcement', 'reward',
    'policy', 'value iteration', 'decision tree', 'naive bayes', 'regression', 'classification',
    'neural network', 'perceptron', 'nlp', 'language model', 'vision', 'robotics', 'uncertainty',
    'optimization', 'gradient', 'expectation', 'maximization', 'clustering', 'dimensionality',
    'representation', 'feature', 'model', 'training', 'evaluation', 'generalization',
  ],
  // CS 760 / Deep Learning — neural nets, backprop, CNN/RNN/transformer, PyTorch, CUDA, fine-tuning
  'deep learning': [
    'neural', 'network', 'backpropagation', 'cnn', 'rnn', 'transformer', 'pytorch', 'tensorflow',
    'gradient', 'training', 'inference', 'gpu', 'cuda', 'model', 'lstm', 'gru', 'attention',
    'bert', 'gpt', 'llm', 'convolutional', 'recurrent', 'residual', 'resnet', 'activation',
    'relu', 'softmax', 'loss', 'regularization', 'dropout', 'batch normalization', 'learning rate',
    'optimizer', 'adam', 'sgd', 'transfer learning', 'fine-tuning', 'lora', 'peft', 'embedding',
    'tokenization', 'dataset', 'evaluation', 'accuracy', 'precision', 'recall', 'perplexity',
    'object detection', 'segmentation', 'image', 'generation', 'diffusion', 'quantization',
    'pruning', 'distillation', 'mixed precision', 'tensor', 'autograd', 'distributed training',
    'checkpoint', 'hyperparameter', 'overfitting', 'underfitting', 'bias', 'variance',
  ],
  // CS 435: Cryptography — RSA, AES, hash functions, TLS, zero-knowledge, PKI, number theory
  'cryptography': [
    'security', 'encryption', 'rsa', 'hash', 'protocol', 'symmetric', 'asymmetric', 'signature',
    'authentication', 'cipher', 'integrity', 'certificate', 'aes', 'block cipher', 'stream cipher',
    'diffie-hellman', 'elliptic curve', 'ecc', 'sha', 'collision', 'hmac', 'dsa', 'ecdsa',
    'pki', 'tls', 'ssl', 'https', 'zero knowledge', 'commitment', 'pseudorandom', 'entropy',
    'modular arithmetic', 'prime', 'padding', 'key exchange', 'forward secrecy', 'vulnerability',
    'attack', 'timing attack', 'side channel', 'privacy', 'anonymity', 'trust', 'verify',
    'digital', 'secret', 'public', 'private', 'nonce', 'salt', 'challenge', 'response',
  ],
  // CS 497: Capstone — full software lifecycle, agile, testing, CI/CD, deployment, team project
  'computer science capstone': [
    'project', 'systems', 'design', 'software', 'agile', 'testing', 'deployment', 'full',
    'stack', 'team', 'engineering', 'scrum', 'sprint', 'requirements', 'architecture',
    'patterns', 'api', 'database', 'frontend', 'backend', 'integration', 'unit testing',
    'documentation', 'code review', 'version control', 'git', 'github', 'ci/cd', 'pipeline',
    'devops', 'production', 'scalability', 'maintainability', 'refactoring', 'milestones',
    'collaboration', 'stakeholder', 'product', 'feature', 'user story', 'kanban', 'retrospective',
    'specification', 'acceptance', 'technical debt', 'presentation',
  ],
  // Math 340/341: Linear Algebra — matrices, eigenvalues, SVD, PCA, linear transforms, optimization
  'linear algebra': [
    'matrix', 'vector', 'eigenvalue', 'eigenvector', 'svd', 'linear', 'transform', 'dimension',
    'orthogonal', 'decomposition', 'optimization', 'gradient', 'numerical', 'determinant',
    'inverse', 'rank', 'null space', 'basis', 'span', 'independence', 'projection', 'least squares',
    'regression', 'pca', 'dimensionality reduction', 'gram-schmidt', 'qr', 'lu', 'cholesky',
    'positive definite', 'quadratic form', 'trace', 'norm', 'dot product', 'tensor', 'multilinear',
    'diagonalization', 'markov', 'stochastic', 'fourier', 'signal', 'compression', 'graphics',
    'rotation', 'translation', 'scaling', 'affine', 'homogeneous', 'system of equations',
  ],
  // Math 319/320: Differential Equations — ODEs, PDEs, Laplace, numerical methods, simulation, control
  'differential equations': [
    'simulation', 'numerical', 'modeling', 'differential', 'ode', 'calculus', 'physics', 'signal',
    'system', 'solver', 'pde', 'partial', 'heat equation', 'wave equation', 'laplace', 'fourier',
    'euler method', 'runge-kutta', 'stability', 'equilibrium', 'phase plane', 'eigenvalue',
    'initial value', 'boundary value', 'separable', 'homogeneous', 'particular solution',
    'series solution', 'power series', 'convolution', 'control', 'feedback', 'oscillation',
    'resonance', 'damping', 'spring', 'fluid', 'heat', 'diffusion', 'wave', 'mechanical',
  ],
  // Game Development — Unity/Unreal/C++/C#, ECS, rendering pipeline, physics, spatial data structures
  'game development': [
    'game', 'rendering', 'performance', 'simulation', 'opengl', 'gpu', 'physics', 'collision',
    'animation', 'graphics', 'engine', 'unity', 'unreal', 'shader', 'glsl', 'hlsl',
    'vertex', 'fragment', 'rasterization', 'ray tracing', 'ecs', 'entity component', 'scene',
    'spatial hashing', 'bvh', 'octree', 'kdtree', 'aabb', 'rigidbody', 'impulse', 'friction',
    'kinematic', 'constraint', 'pathfinding', 'astar', 'navmesh', 'steering', 'behavior tree',
    'state machine', 'particle', 'audio', 'asset pipeline', 'lod', 'culling', 'draw call',
    'batching', 'instancing', 'texture', 'mesh', 'skeleton', 'keyframe', 'procedural', 'profiling',
    'optimization', 'frame rate', 'fps', 'latency', 'networking', 'prediction', 'rollback',
    'multiplayer', 'deterministic', 'lockstep', 'real-time', 'cache', 'memory', 'cpu', 'simd',
  ],
  // Web Development (CS 571) — HTML/CSS/JS/React, Node.js, REST, databases, auth, CI/CD, security
  'web development': [
    'frontend', 'backend', 'javascript', 'html', 'css', 'react', 'node', 'rest', 'http',
    'database', 'full', 'stack', 'web', 'typescript', 'express', 'api', 'json', 'ajax',
    'responsive', 'async', 'await', 'promise', 'fetch', 'cors', 'authentication', 'authorization',
    'jwt', 'oauth', 'session', 'cookie', 'postgresql', 'mysql', 'mongodb', 'nosql', 'graphql',
    'websocket', 'spa', 'ssr', 'bundler', 'testing', 'jest', 'accessibility', 'performance',
    'caching', 'cdn', 'deployment', 'docker', 'nginx', 'security', 'xss', 'csrf', 'tls',
    'ci/cd', 'github actions', 'cloud', 'serverless', 'microservices', 'load balancing',
  ],
  // AP CS A — Java, OOP, arrays, recursion, sorting, basic data structures (CollegeBoard)
  'ap computer science a': [
    'java', 'oop', 'object-oriented', 'algorithm', 'array', 'class', 'inheritance', 'recursion',
    'sorting', 'data', 'interface', 'abstract', 'polymorphism', 'encapsulation', 'list',
    'arraylist', 'method', 'constructor', 'static', 'loop', 'conditional', 'string', 'exception',
    'casting', 'generic', 'comparable', 'selection sort', 'insertion sort', 'binary search',
  ],
  // AP CS Principles — abstraction, algorithms, data, internet, networking, cybersecurity
  'ap computer science principles': [
    'algorithm', 'programming', 'data', 'internet', 'abstraction', 'computational', 'problem',
    'solving', 'decomposition', 'iteration', 'conditional', 'function', 'binary', 'bits',
    'network', 'packet', 'protocol', 'ip', 'dns', 'http', 'encryption', 'security', 'privacy',
    'cybersecurity', 'visualization', 'impact', 'bias', 'simulation',
  ],
  // AP Statistics — probability, distributions, regression, inference, hypothesis testing
  'ap statistics': [
    'statistics', 'probability', 'distribution', 'regression', 'inference', 'data', 'analysis',
    'hypothesis', 'sampling', 'mean', 'median', 'variance', 'standard deviation', 'normal',
    'binomial', 'confidence interval', 'significance', 'correlation', 'residual', 'anova',
    'chi-square', 'simulation', 'bootstrap', 'random', 'experimental design', 'bias',
    'margin of error', 'prediction', 'model',
  ],
  // AP Biology — genetics, molecular biology, cell, genomics, biochemistry, biotechnology
  'ap biology': [
    'biology', 'genetics', 'cell', 'molecular', 'genomics', 'evolution', 'protein', 'dna',
    'gene', 'rna', 'transcription', 'translation', 'replication', 'mutation', 'pcr',
    'gel electrophoresis', 'crispr', 'cloning', 'sequencing', 'bioinformatics', 'metabolism',
    'enzyme', 'membrane', 'mitosis', 'meiosis', 'mendelian', 'allele', 'chromosome',
    'natural selection', 'fitness', 'ecology', 'population', 'photosynthesis', 'respiration',
  ],
  // AP Language and Composition — rhetorical analysis, argumentation, synthesis, writing
  'ap language and composition': [
    'writing', 'communication', 'analysis', 'argument', 'rhetoric', 'synthesis', 'evidence',
    'audience', 'purpose', 'style', 'tone', 'documentation', 'research', 'citation',
    'persuasion', 'grammar', 'clarity', 'technical writing',
  ],
  // AP Literature and Composition — literary analysis, critical thinking, close reading
  'ap literature and composition': [
    'writing', 'analysis', 'critical', 'literature', 'theme', 'character', 'symbolism',
    'irony', 'metaphor', 'poetry', 'comparison', 'interpretation', 'narrative', 'argument',
  ],
};


// ── Profession-specific bullet voice rules ───────────────────────────────────
const PROFESSION_VOICE = {
  SWE_General: 'DOMAIN VOICE (Software Engineering): ' +
    'ONE claim per bullet. Connector: "via" introduces the technique. Pattern: "[Action verb] [component/system] [metric] via [technique] across [scope]." ' +
    'NO em-dash chains stacking multiple facts. One metric per bullet, bolded. ' +
    'Bold: specific named tools/libraries (**PyTorch**, **Kafka+MongoDB**, **Neo4j**) + primary metric. ' +
    'Lead with system impact (conflicts eliminated, runtime reduced). Terse, production-focused. No clinical/biological framing. ' +
    'MATCH THIS STYLE: "Eliminated **200+** satellite scheduling conflicts via **Python** memoization & DP across **1,000+** active satellites." ' +
    'NOT: "Built plugin in 4 weeks — offline ASR via C/C++ JNI, CoT rendering — 100% accuracy, ~5% WER, 10s latency."',

  AIML_Engineering: 'DOMAIN VOICE (AI/ML Engineering): ' +
    'Pattern: "[Action verb] [framework/model] [technique], [outcome metric]." Connector: comma before measured result. ' +
    'Name the specific framework first (**PyTorch**, **W&B**, **TransferAgent**), then technique, then comma + metric. ' +
    'Bold: framework and model names. Benchmark comparisons (outperformed ReAct 15pp) and architecture names (scVI, scANVI) valued. ' +
    'MATCH THIS STYLE: "Optimized **PyTorch** DataLoader across **4** scRNA-seq architectures, cutting runtime **80→27 min**." ' +
    'Also: "Built **TransferAgent** NLP pipeline for literature synthesis via entity extraction, cutting manual review **~60%**." ' +
    'NOT: "Reduced runtime from 80 to 27 minutes using PyTorch — applied DataLoader, batching, memory layout."',

  DataScience: 'DOMAIN VOICE (Data Science): ' +
    'Pattern: "[Action verb] [system/metric] via [statistical framework] across [scope/architectures]." Connector: "via". ' +
    'Name validation methods (stratified k-fold, W&B, F1, AUC, p-value). Named frameworks and architecture lists signal rigor. ' +
    'Bold: frameworks (**scikit-learn**, **PyTorch**, **W&B**, **OpenCV**) and architecture/dataset names. ' +
    'MATCH THIS STYLE: "Benchmarked **5** classifiers via **scikit-learn** on **70K** dermoscopic images using **OpenCV** preprocessing." ' +
    'Also: "Reduced scRNA-seq pipeline runtime **80→27 min** via **PyTorch** profiling across **4** architectures." ' +
    'NOT: "Built model that achieves 95% accuracy on skin cancer images using Decision Tree approach."',

  FinTech: 'DOMAIN VOICE (Quantitative Finance / FinTech): ' +
    'Connectors: "at" for performance specs (events/sec, ms latency), "with" for reliability/correctness features. ' +
    'Pattern: "[Action verb] [system] at [throughput/latency metric] with [reliability mechanism]." ' +
    'Exact precision metrics: throughput, latency in ms, O(n log n) complexity notation signals quant sensibility. ' +
    'Bold: tech stack (**Kafka+MongoDB**, **DuckDB+Redis**) and latency/throughput metrics. No p<0.05 framing. ' +
    'MATCH THIS STYLE: "Built **Kafka+MongoDB** pipeline at thousands of events/sec with dead-letter queue recovery." ' +
    'Also: "Built **DuckDB+Redis** analytics pipeline with LLM query interface at **<1s** latency." ' +
    'NOT: "Engineered event-driven system that handles high throughput with at-least-once delivery semantics."',

  CompBio_Research: 'DOMAIN VOICE (Computational Biology / Academic Research): ' +
    'Full methodology chain expected. Pattern: "[Action verb] [condition] [dataset] [metric] via [method chain] with [tracking], [outcome] for [research context]." ' +
    'Name architectures explicitly (scVI, scANVI, scGen, AmortizedLDA). Include lab scale (10-person lab), statistical validation (p<0.05, stratified k-fold), publication venue (Nature Bioinformatics). ' +
    'Bold: specific tools (**W&B**, **scikit-learn**, **R**, **PyTorch**, **OpenCV**) and named architecture lists. ' +
    'MATCH THIS STYLE: "Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via systematic profiling across **scVI, scANVI, scGen, & AmortizedLDA** with **W&B** tracking, identifying optimal configurations within a 10-person lab." ' +
    'Also: "Trained **Random Forest** on miRNA sequences achieving **95%** predictive accuracy (p<0.05) via stratified k-fold CV in **R**, quantifying cancer biomarker features through enrichment pathway analysis." ' +
    'NOT: "Reduced runtime 80→27 min via PyTorch batching across 4 architectures."',

  CompBio_Industry: 'DOMAIN VOICE (Computational Biology / Industry): ' +
    'Connector: "via ... to". Pattern: "[Action verb] [biology condition/dataset] via [method] to [outcome metric]." ' +
    'Name specific biology datasets or conditions (glioblastoma, ISIC, Scripps miRNA, scRNA-seq) — specificity signals domain fluency. ' +
    'Bold: specific tools (**W&B**, **scikit-learn**, **OpenCV**) and named biology datasets/architecture lists. ' +
    'Production-grade framing; validation inline, not deeply academic. ' +
    'MATCH THIS STYLE: "Analyzed scRNA-seq on **scVI, scANVI, scGen, AmortizedLDA** via **W&B** to reduce glioblastoma runtime **80→27 min**." ' +
    'Also: "Validated **95%** cancer biomarker accuracy via **Decision Tree** by F1, precision/recall & stratified train/test split." ' +
    'NOT: "Optimized ML training pipeline 80→27 min using W&B tracking and DataLoader batching."',

  HealthTech: 'DOMAIN VOICE (Health Technology / Clinical Research): ' +
    'Full methodology + named classifiers + statistical validation + clinical outcome. ' +
    'Pattern: "[Action verb] [clinical condition/dataset] [metric] via [methodology] for [clinical purpose] at [institution]." ' +
    'Named classifiers (Decision Tree, SVC, KNN), p-values, ISIC/HAM10000 dataset, institution context expected. ' +
    'Bold: classifier tools (**scikit-learn**, **OpenCV**) and primary metric. Always state clinical purpose ("for precision medicine", "for clinical oncology"). ' +
    'MATCH THIS STYLE: "Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via batch-processing optimization across **4** model architectures for precision medicine workflows at UW-Madison Medical Center." ' +
    'Also: "Trained **6 scikit-learn** classifiers on **OpenCV**-preprocessed ISIC/HAM10000 images, achieving **95%** skin cancer accuracy via F1, precision/recall, & train/test split." ' +
    'NOT: "Reduced ML pipeline runtime 80→27 min using PyTorch batching across architectures."',

  HealthTech_Industry: 'DOMAIN VOICE (Health Technology / Industry Product): ' +
    'Production-focused, shorter than clinical research register. ' +
    'Pattern: "[Action verb] [system/pipeline] [metric] via [technique] for [clinical deployment context]." ' +
    '"Precision medicine research", "clinical decision support", "enterprise scale" are key closing phrases. ' +
    'Bold: tech stack (**PyTorch**, **scikit-learn**, **W&B**, **Kafka+MongoDB**) and primary metric. State clinical purpose but keep concise. ' +
    'MATCH THIS STYLE: "Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via **PyTorch** profiling across **4** model architectures for precision medicine research." ' +
    'Also: "Built NLP pipeline cutting clinical literature review **~60%** via entity extraction & cross-paper scoring." ' +
    'NOT: "Optimized model training pipeline achieving 80→27 min runtime for clinical use cases."',

  AIML_HealthTech: 'DOMAIN VOICE (AI/ML + Health Technology): ' +
    'EVERY bullet has BOTH halves: ML technique named → clinical purpose stated. ' +
    'Pattern: "[Action verb] [ML tech] on [clinical dataset/domain] for [clinical purpose] [metric]." ' +
    'Bold: ML frameworks (**PyTorch**, **W&B**, **scikit-learn**) + clinical dataset names (**scVI, scANVI, scGen**, ISIC/HAM10000). ' +
    '"For Nature Bioinformatics co-authorship & clinical genomics reproducibility" is a strong closer where applicable. ' +
    'MATCH THIS STYLE: "Validated convergence across **4** scRNA-seq architectures via **W&B** for Nature Bioinformatics co-authorship & clinical genomics reproducibility." ' +
    'Also: "Optimized **PyTorch** DataLoader on **scVI, scANVI, scGen, AmortizedLDA** for scRNA-seq runtime **80→27 min**." ' +
    'NOT: "Achieved 80→27 min runtime improvement via PyTorch DataLoader optimization."',

  General: 'DOMAIN VOICE (General / Broad Audience): ' +
    'Pattern: "[Action verb] [component] [what it captures/enables] [metric] for [scope/team]." ' +
    'Lead with the largest metric bolded. Emphasize engineering decisions and technical scale over domain-specific context. ' +
    'Bold: specific named tools (**Neo4j**, **Kafka+MongoDB**, **PyTorch**, **Docker**, **GitHub Actions**) + primary scale metric. ' +
    'No domain jargon (no glioblastoma, no HIPAA, no compliance-grade) — let technical approach stand alone. ' +
    'MATCH THIS STYLE: "Engineered **Neo4j** knowledge graph with LLM plugin capturing **300–500** nodes & **1,000–2,500** edges for **30-engineer** team onboarding." ' +
    'Also: "Built **Kafka+MongoDB** pipeline at thousands of events/sec with dead-letter queue recovery." ' +
    'NOT: "Built knowledge graph with clinical entity extraction pipeline for enterprise onboarding use case."',

  Infrastructure: 'DOMAIN VOICE (Infrastructure / Distributed Systems): ' +
    'Pattern: "[Action verb] [named component] [scale metric] via [mechanism] with [guarantee]." ' +
    'Name the specific components, never the category — "5 components: MongoDB, AWS S3, CDN, Istio & Kafka" outscores "distributed system". ' +
    'State the guarantee, not the effort. Delivery semantics and recovery paths are this domain currency. ' +
    'Bold: named infrastructure (**Kafka**, **Istio**, **Kubernetes**, **Neo4j**) + primary scale metric. ' +
    'Bullet length 12-18 words, one line. No clinical, research, or product-marketing language. ' +
    'MATCH THIS STYLE: "Built **Kafka+MongoDB** pipeline at thousands events/sec with dead-letter queue recovery." ' +
    'NOT: "Built a scalable and robust data platform that handles high volumes of events at scale."',

  LLM_Agents: 'DOMAIN VOICE (LLM / Agent Systems): ' +
    'Pattern: "[Action verb] [agent component] [benchmark delta] via [technique] across [task volume]." ' +
    'Benchmark comparisons against a named baseline are the currency — state the baseline and the delta in points. ' +
    'Bold: model and provider names (**Claude**, **Qwen**, **Llama**), harness names, and the benchmark delta. ' +
    'Name the eval surface (task count, judge method). Serving and orchestration detail beats prompt-engineering detail. ' +
    'MATCH THIS STYLE: "Architected failure-driven self-improvement loop beating ReAct **15pp** across **5,000+** tasks via LLM-as-judge." ' +
    'NOT: "Used cutting-edge LLMs to build an innovative agent that improves itself over time."',

  FullStack: 'DOMAIN VOICE (Full-Stack / Product Engineering): ' +
    'Pattern: "[Action verb] [surface shipped] via [framework] [adoption or performance metric]." ' +
    'Name the surface a user touches and prove you own both ends — API plus interface, not one alone. ' +
    'Bold: framework names (**Next.js**, **React**, **TypeScript**, **FastAPI**) + the adoption or latency metric. ' +
    'Product outcome beats internal mechanism. No infrastructure-guarantee vocabulary, no research framing. ' +
    'MATCH THIS STYLE: "Built affiliate referral system in **React** & **TypeScript**, lifting sign-ups **35%** across 3 acquisition channels." ' +
    'NOT: "Leveraged a modern tech stack to deliver a seamless and dynamic user experience."',
};

// Domain-specific example bullets drawn from actual domain resume files.
// Used in promptCondense EXACT FORMAT section so Claude pattern-matches the right style.
const DOMAIN_FORMAT_EXAMPLES = {
  SWE_General: [
    '- Eliminated **200+** satellite scheduling conflicts via **Python** memoization & DP across **1,000+** active satellites.',
    '- Reduced scRNA-seq pipeline runtime **80→27 min** via **PyTorch** DataLoader optimization across **4** architectures.',
  ],
  AIML_Engineering: [
    '- Optimized **PyTorch** DataLoader across **4** scRNA-seq architectures, cutting runtime **80→27 min**.',
    '- Built **TransferAgent** NLP pipeline for literature synthesis via entity extraction, cutting manual review **~60%**.',
  ],
  DataScience: [
    '- Reduced scRNA-seq pipeline runtime **80→27 min** via **PyTorch** profiling across **4** architectures.',
    '- Benchmarked **5** classifiers via **scikit-learn** on **70K** dermoscopic images using **OpenCV** preprocessing.',
  ],
  FinTech: [
    '- Built **Kafka+MongoDB** pipeline at thousands of events/sec with dead-letter queue recovery.',
    '- Built **DuckDB+Redis** analytics pipeline with LLM query interface at **<1s** latency.',
  ],
  CompBio_Research: [
    '- Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via systematic profiling across **scVI, scANVI, scGen, & AmortizedLDA** with **W&B** tracking, identifying optimal configurations within a 10-person lab.',
    '- Trained **Random Forest** on miRNA sequences achieving **95%** predictive accuracy (p<0.05) via stratified k-fold CV in **R**, quantifying cancer biomarker features through enrichment pathway analysis.',
  ],
  CompBio_Industry: [
    '- Analyzed scRNA-seq on **scVI, scANVI, scGen, AmortizedLDA** via **W&B** to reduce glioblastoma runtime **80→27 min**.',
    '- Validated **95%** cancer biomarker accuracy via **Decision Tree** by F1, precision/recall & stratified train/test split.',
  ],
  HealthTech: [
    '- Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via batch-processing optimization across **4** model architectures for precision medicine workflows at UW-Madison Medical Center.',
    '- Trained **6 scikit-learn** classifiers on **OpenCV**-preprocessed ISIC/HAM10000 images, achieving **95%** skin cancer accuracy via F1, precision/recall, & train/test split.',
  ],
  HealthTech_Industry: [
    '- Reduced glioblastoma scRNA-seq pipeline runtime **80→27 min** via **PyTorch** profiling across **4** model architectures for precision medicine research.',
    '- Built NLP pipeline cutting clinical literature review **~60%** via entity extraction & cross-paper scoring.',
  ],
  AIML_HealthTech: [
    '- Optimized **PyTorch** DataLoader on **scVI, scANVI, scGen, AmortizedLDA** for scRNA-seq runtime **80→27 min**.',
    '- Validated convergence across **4** scRNA-seq architectures via **W&B** for Nature Bioinformatics co-authorship & clinical genomics reproducibility.',
  ],
  General: [
    '- Engineered **Neo4j** knowledge graph with LLM plugin capturing **300–500** nodes & **1,000–2,500** edges for **30-engineer** team onboarding.',
    '- Built **Kafka+MongoDB** pipeline at thousands of events/sec with dead-letter queue recovery.',
  ],
  Infrastructure: [
    '- Validated TAK-media distributed pipeline across **5** components: **MongoDB**, **AWS S3**, CDN, **Istio** & **Kafka**.',
    '- Designed cot-ds REST API /markers query layer with **5** filter dimensions at full backward compatibility.',
  ],
  LLM_Agents: [
    '- Architected failure-driven self-improvement loop beating ReAct **15pp** across **5,000+** tasks via LLM-as-judge.',
    '- Built unified LLM serving layer across 4 providers: **Claude**, **Grok**, **Llama** & **Qwen** via adapter interfaces.',
  ],
  FullStack: [
    '- Built affiliate referral system in **React** & **TypeScript**, lifting sign-ups **35%** across 3 acquisition channels.',
    '- Designed **FastAPI** REST API serving **75** pre-cached questions across 3 sections without LLM round-trip.',
  ],
};

// Classify JD text into a profession bucket for voice selection.
// Role title is scored first — if it carries a specific domain signal, that wins immediately
// without consulting the JD body. Company "About" sections inject domain noise irrelevant to
// the actual role, so title-first prevents FinTech/HealthTech company boilerplate from
// overriding a clearly scoped title like "Android Intern" or "ML Research Intern".
function classifyJdBucket(jdText, role = '') {
  const lower = jdText.toLowerCase();
  const score = kws => kws.filter(k => lower.includes(k)).length;

  // --- Title-first pass: specific signals beat everything ---
  if (role) {
    const t = role.toLowerCase();
    const tScore = kws => kws.filter(k => t.includes(k)).length;

    const tFinTech    = tScore(['quant', 'quantitative', 'trading', 'algorithmic', 'hedge fund', 'derivatives', 'risk analyst']);
    const tCompBio    = tScore(['bioinformatics', 'computational biology', 'genomics', 'computational bio']);
    const tHealthTech = tScore(['clinical', 'health tech', 'healthtech', 'medical', 'biotech', 'pharma', 'patient']);
    const tAIML      = tScore(['machine learning', 'ml engineer', 'ai engineer', 'nlp', 'deep learning', 'llm', 'computer vision', 'mlops', 'research scientist', 'applied scientist']);
    const tDS        = tScore(['data scientist', 'data analyst', 'data science', 'analytics engineer', 'business intelligence']);
    const tSWE       = tScore(['android', 'ios', 'mobile', 'kotlin', 'swift', 'flutter', 'react native', 'embedded', 'firmware', 'systems programming']);
    const tInfra     = tScore(['devops', 'sre', 'site reliability', 'platform engineer', 'infrastructure', 'distributed systems', 'backend engineer', 'systems engineer']);
    const tAgents    = tScore(['agent', 'agentic', 'llm engineer', 'inference', 'rag']);
    const tFullStack = tScore(['full stack', 'full-stack', 'fullstack', 'frontend', 'front-end', 'web developer', 'product engineer']);

    // Compound title signals
    if (tAIML >= 1 && tHealthTech >= 1) return 'AIML_HealthTech';
    if (tCompBio >= 1 && tHealthTech >= 1) return 'CompBio_Industry';
    if (tCompBio >= 1) return 'CompBio_Research';
    if (tHealthTech >= 1) return 'HealthTech_Industry';

    // Specific single-domain title signals
    // Key order is the tie-break: the loop keeps the first key holding the max, so
    // the narrower buckets are listed first. "LLM Agent Engineer" scores 1 on both
    // tAIML ('llm') and tAgents ('agent'); listing LLM_Agents first is what stops
    // the broader AIML bucket from swallowing it.
    const titleSpecific = {
      Infrastructure: tInfra, LLM_Agents: tAgents, FullStack: tFullStack,
      FinTech: tFinTech, AIML_Engineering: tAIML, DataScience: tDS, SWE_General: tSWE,
    };
    let bestTitle = null, bestTitleScore = 0;
    for (const [bucket, s] of Object.entries(titleSpecific)) {
      if (s > bestTitleScore) { bestTitleScore = s; bestTitle = bucket; }
    }
    if (bestTitleScore >= 1) return bestTitle;
  }

  // --- Fallback: full JD body scoring (used when title is generic, e.g. "Software Engineer Intern") ---
  const sFinTech    = score(['trading', 'algorithmic', 'quantitative', 'risk', 'financial', 'market data', 'low latency', 'high frequency', 'hedge fund', 'derivatives']);
  const sCompBio    = score(['genomics', 'rna-seq', 'bioinformatics', 'sequencing', 'gene expression', 'molecular', 'single-cell', 'computational biology', 'scrna', 'scRNA-seq']);
  const sCompBioInd = score(['biotech', 'pharma', 'startup', 'clinical trial', 'drug discovery', 'bioinformatics pipeline', 'production', 'enterprise', 'industry']);
  const sHealthTech = score(['clinical', 'patient', 'hipaa', 'hl7', 'fhir', 'ehr', 'emr', 'diagnostic', 'healthcare', 'medical']);
  const sHTIndustry = score(['saas', 'product', 'startup', 'enterprise', 'scale', 'platform', 'commercial', 'b2b']);
  const sAIML      = score(['neural network', 'model training', 'pytorch', 'tensorflow', 'machine learning', 'inference', 'llm', 'gpu', 'cuda', 'fine-tuning', 'transformer', 'mlops', 'deep learning']);
  const sDS        = score(['data analysis', 'statistical', 'feature engineering', 'a/b test', 'analytics', 'data science', 'business intelligence', 'pandas', 'scikit-learn', 'dashboards']);
  const sSWE       = score(['distributed system', 'backend', 'microservice', 'kafka', 'kubernetes', 'throughput', 'latency', 'concurrency', 'database', 'cloud infrastructure', 'api design', 'systems programming', 'threading', 'linux', 'high-performance', 'from scratch', 'os design', 'network programming', 'operating system', 'compilers', 'data structures']);
  const sInfra     = score(['fault tolerance', 'fault-tolerant', 'dead-letter', 'event-driven', 'service mesh', 'observability', 'consensus', 'replication', 'sharding', 'availability', 'idempotent', 'message queue', 'orchestration', 'terraform', 'reliability']);
  const sAgents    = score(['agent', 'agentic', 'tool use', 'retrieval-augmented', 'rag', 'prompt', 'context window', 'eval harness', 'llm-as-judge', 'multi-agent']);
  const sFullStack = score(['react', 'next.js', 'frontend', 'front-end', 'typescript', 'user interface', 'responsive', 'component library', 'rest api', 'full stack', 'full-stack']);

  // Compound domains — checked first (most specific, require two independent signal groups)
  if (sAIML >= 2 && sHealthTech >= 2)    return 'AIML_HealthTech';
  if (sCompBio >= 2 && sCompBioInd >= 2) return 'CompBio_Industry';
  if (sCompBio >= 2)                     return 'CompBio_Research';
  if (sHealthTech >= 2 && sHTIndustry >= 2) return 'HealthTech_Industry';
  if (sHealthTech >= 2)                  return 'HealthTech';

  // Infrastructure and LLM_Agents are checked before SWE_General because their
  // signal words are a strict superset of the generic backend vocabulary — scoring
  // them flat lets SWE_General win every infra JD on volume alone.
  if (sInfra >= 3) return 'Infrastructure';
  if (sAgents >= 3) return 'LLM_Agents';

  // Single-signal domains
  const simple = {
    FinTech: sFinTech, AIML_Engineering: sAIML, DataScience: sDS, SWE_General: sSWE,
    Infrastructure: sInfra, LLM_Agents: sAgents, FullStack: sFullStack,
  };
  let best = 'General', bestScore = 0;
  for (const [bucket, s] of Object.entries(simple)) {
    if (s > bestScore) { bestScore = s; best = bucket; }
  }
  return bestScore >= 2 ? best : 'General';
}


// Returns { primary: courses with score>0 sorted by relevance, fill: score=0 courses }.
// No hard cap — all JD-matched courses are always included; fill courses are for page fill only.
function selectCoursework(eduLines, kws) {
  const courseLine = eduLines.find(l => l.startsWith('Coursework:'));
  if (!courseLine) return null;
  const courses = courseLine.replace(/^Coursework:\s*/, '').split(',').map(c => c.trim()).filter(Boolean)
    .filter(c => c.toLowerCase() !== 'ap computer science a');
  const scored = courses.map(course => {
    const cLower = course.toLowerCase();
    const extra  = COURSE_CONCEPT_MAP[cLower] || [];
    const allKws = [...new Set([...cLower.split(/\s+/), ...extra])];
    const score  = kws.filter(kw => allKws.some(ck => ck.includes(kw) || kw.includes(ck))).length;
    return { course, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return {
    primary: scored.filter(s => s.score > 0).map(s => s.course),
    fill:    scored.filter(s => s.score === 0).map(s => s.course),
  };
}

// Score a single tech row by counting JD keyword matches in its item list.
function scoreTechRow(row, kws) {
  const text = row.replace(/\*\*[^*]+:\*\*\s*/, '').toLowerCase();
  return kws.filter(kw => text.includes(kw)).length;
}

// Sort tech rows by JD relevance. Returns array of { row, score }.
function rankTechRows(techLines, kws) {
  return techLines
    .map(row => ({ row, score: scoreTechRow(row, kws) }))
    .sort((a, b) => b.score - a.score);
}

// Min score thresholds: only include entries with meaningful JD overlap.
// Caps prevent overflow; threshold prevents padding with irrelevant content.
const SECTION_CAPS      = { EXPERIENCE: 4, 'TECHNICAL PROJECTS': 6, LEADERSHIP: 3 };
const SECTION_MIN_SCORE = { EXPERIENCE: 1, 'TECHNICAL PROJECTS': 1, LEADERSHIP: 1 };

function selectTopEntries(entries, kws) {
  const groups = { EXPERIENCE: [], 'TECHNICAL PROJECTS': [], LEADERSHIP: [] };
  for (const e of entries) {
    if (groups[e.section]) groups[e.section].push({ ...e, score: scoreEntry(e, kws) });
  }
  const top = (arr, section) => arr
    .filter(e => e.score >= SECTION_MIN_SCORE[section])
    .sort((a, b) => b.score - a.score)
    .slice(0, SECTION_CAPS[section]);
  return [
    ...top(groups['EXPERIENCE'],         'EXPERIENCE'),
    ...top(groups['TECHNICAL PROJECTS'], 'TECHNICAL PROJECTS'),
    ...top(groups['LEADERSHIP'],         'LEADERSHIP'),
  ];
}

// Async version of callClaude — used to parallelize independent Haiku calls
function callClaudeAsync(prompt, model) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), '_jd_md_prompt_' + Date.now() + '_' + Math.floor(Math.random()*1e6) + '.txt');
    fs.writeFileSync(tmp, prompt, 'utf8');
    exec(
      '"' + CLAUDE_BIN + '" -p --model ' + model + ' < "' + tmp + '"',
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 900000, shell: '/bin/zsh',
        cwd: SUBPROCESS_CWD,
        env: { ...process.env, CLAUDE_CODE_DISABLE_HOOKS: '1', CLAUDE_CODE_DISABLE_TELEMETRY: '1' } },
      (err, stdout, stderr) => {
        try { fs.unlinkSync(tmp); } catch (_) {}
        if (err) {
          // ETIMEDOUT race recovery: process exited OK but timeout fired simultaneously
          if (stdout && stdout.trim().length > 100) resolve(stdout);
          else { if (stderr) err.message += '\nSTDERR: ' + stderr; reject(err); }
        } else {
          resolve(stdout);
        }
      }
    );
  });
}

// -- Prompt: TECHNOLOGIES-only section (Haiku) -------------------------------

function promptTech(rankedTechRows, kwList) {
  return [
    'You generate ONE section of a resume. Output ONLY the TECHNOLOGIES section markdown. No preamble, no other sections, no commentary.',
    '',
    'JD KEYWORDS: ' + kwList,
    '',
    'TECHNOLOGIES INPUT (rows pre-ranked by JD relevance — score in [brackets]):',
    rankedTechRows.map(r => '[' + r.score + '] ' + r.row).join('\n'),
    '',
    'FILTERING RULES: (A) The **Languages:** row is ALWAYS included verbatim — never drop any language from it. (B) For all other rows, within each row keep ONLY items that (1) appear verbatim or near-verbatim in JD KEYWORDS, OR (2) are direct technical prerequisites of a JD keyword (e.g. if JD says "C++" keep memory-management, threading). Do NOT drop items just because they are common — keep them if they exist in the vault row and plausibly relate to the JD. Include rows with score > 0. Score-0 rows only if items clearly match JD context.',
    '',
    'OUTPUT format (start with "## TECHNOLOGIES", one **Category:** items line per row, nothing else):',
    '## TECHNOLOGIES',
    '**[Category]:** item1, item2, item3',
    '[repeat for each row]',
  ].join('\n');
}

// -- Prompt: condense vault entries -> printable bullets ---------------------

const ACTION_VERBS = [
  'built','engineered','designed','developed','implemented','architected',
  'trained','validated','deployed','created','reduced','increased',
  'optimized','automated','led','managed','directed','founded','scaled',
  'collaborated','generated','improved','produced','delivered','drove',
  'achieved','established','launched','maintained','integrated','extracted',
  'analyzed','tested','wrote','published','earned','served','taught',
  'coached','expanded','applied',
].join(', ');
// Built from the compiler's list, not the shorter prompt list above. When these
// diverged, Call 1 reported "eliminated" and "extended" as non-action verbs even
// though generate_latex.js accepts both, sending Call 2 to fix a non-violation.
const ACTION_VERB_SET = new Set(SPEC_ACTION_VERBS);

const BANNED_TERMS = [
  'trading','bloomberg','derivatives','sharpe ratio','monte carlo',
  'market data','financial modeling','epic','cerner','dicom',
  'snomed','loinc','telehealth','remote monitoring','pytest',
  // §11.2 buzzword patterns
  'dynamic','at scale','at population scale','hallucination-free','provider-agnostic',
  'via adapter pattern','zero-code model','embedded sql analytics',
  'population health governance','clinical institutional knowledge',
  // §11.3 banned jargon (compile-enforced by generate_latex.js — must match exactly)
  'mission-critical','compliance-grade','idempotent','fault-tolerant','at-scale',
  'zero data loss','zero-loss','high-throughput','high throughput',
  'deterministic python','nlp query interface','ml inference',
  'interchangeably without code changes','orchestrate','orchestrated','orchestrating',
  'spearhead','spearheaded','pioneered','revolutionized','disrupted',
].join(', ');

// §11 — Deterministic post-processing (zero token cost)
// Applied to all LLM bullet output. Enforces rules the model might miss.
function enforceFormatRules(text) {
  const lines = text.split('\n');
  const out = lines.map(line => {
    if (!line.startsWith('- ')) return line;
    // Strip pytest from Technologies/tools header lines
    if (/\*\*(Languages|Technologies|Systems|Dev Tools?|Developer Tools?|Data|Systems & Data|Data & Analytics):\*\*/.test(line)) {
      line = line.replace(/,?\s*pytest\s*(?=,|$)/gi, '').replace(/,\s*,/g, ',').replace(/,\s*$/, '');
    }
    // §11.4 — no semicolons in bullets
    line = line.replace(/;/g, ',');
    // §11.3 — comma-joined adjective pairs → "and"
    line = line.replace(/\b(reproducible|ACID-compliant|HIPAA-compliant|scalable),\s*(auditable|deterministic|reproducible)\b/gi,
      (_, a, b) => a + ' and ' + b);
    // §11.1 — strip bold from never-bold terms
    line = line.replace(/\*\*(NLP|RAG|CV|DP|CI\/CD|ACID|HIPAA|HL7|FHIR|ACID-compliant|HIPAA-compliant|hallucination-free|deterministic)\*\*/g,
      (_, m) => m);
    // §11.2 — buzzword replacement
    line = line
      .replace(/\bprovider-agnostic\b/gi, 'multi-provider')
      .replace(/\bvia adapter pattern for swappable model backends\b/gi, 'without code changes')
      .replace(/\bzero-code model switching\b/gi, 'without code changes')
      .replace(/\bNLP query interface\b/gi, 'natural language query interface')
      .replace(/\bembedded SQL analytics\b/gi, 'SQL analytics')
      .replace(/\bpopulation health governance\b/gi, 'across 45M population records')
      .replace(/\bclinical institutional knowledge management\b/gi, 'institutional knowledge documentation')
      .replace(/\bhallucination-free\b/gi, 'reproducible')
      .replace(/\bat population scale\b/gi, 'over 45M records')
      .replace(/\bat scale\b(?!\s+of|\s+\d)/gi, '');
    return line;
  });
  return out.join('\n');
}

// Caps raw bullets sent per entry to the trim needed (2x the output count Call 1 is asked to pick),
// scored by JD keyword overlap -- cuts prompt bloat on entries with many vault bullets (e.g. Leidos: 12)
// without changing which bullets are eligible for selection (still picks from the most relevant ones).
const BULLET_SEND_CAP = { EXPERIENCE: 8, 'TECHNICAL PROJECTS': 6, LEADERSHIP: 4 };

function selectTopBullets(bullets, kws, maxCount) {
  if (bullets.length <= maxCount) return bullets;
  return bullets
    .map(b => ({ b, score: kws.filter(k => b.toLowerCase().includes(k)).length }))
    .sort((x, y) => y.score - x.score)
    .slice(0, maxCount)
    .map(x => x.b);
}

function promptCondense(selected, jdText, role, company, domainVoice, domainKey) {
  const condenseKws = jdKeywords(jdText);
  const blocks = selected.map(e => {
    const cap = BULLET_SEND_CAP[e.section] || e.bullets.length;
    const capped = selectTopBullets(e.bullets, condenseKws, cap);
    return '=== ' + e.section + ': ' + e.header + ' ===\n' +
      capped.map((b, i) => '  [B' + (i+1) + '] ' + b).join('\n') +
      '\n[VAULT NOTE] ' + (e.vaultNote || '(none)');
  }).join('\n\n');

  return [
    `Condense master vault resume bullets into printable bullets for ${require('./latex_contract').CONTACT.name}.`,
    'Target: ' + role + ' at ' + company,
    '',
    'JOB DESCRIPTION — ACT AS ATS PARSER FIRST: before writing any bullet, mentally extract the top 15 exact keywords, skill names, outcome terms, and domain vocabulary this company uses. Rank them by frequency and importance. These exact terms (not synonyms, not paraphrases) must appear verbatim in your bullets to maximize ATS keyword match rate. Map each term to the closest vault experience before condensing.',
    jdText,
    '',
    '[Internal ATS extraction step: identify top 15 exact JD phrases for skills, outcomes, and traits — hold these while writing every bullet below.]',
    '',
    '---',
    '',
    'VAULT ENTRIES TO CONDENSE:',
    blocks,
    '',
    '---',
    '',
    'HARD FORMAT RULES (PDF compile-enforced -- violations break build):',
    '- <= 35 words per bullet',
    '- Must start with one of: ' + ACTION_VERBS,
    '- Must contain >= 1 metric (number, %, time delta, count, score, team size)',
    '- Wrap the single most impactful metric in **double asterisks**',
    '- NEVER use: ' + BANNED_TERMS,
    '- BOLDING: bold ONLY specific named tools/libraries/models/infrastructure products. Examples to bold: **PyTorch**, **TensorFlow**, **scikit-learn**, **OpenCV**, **W&B**, **GPT-4o**, **Groq Llama**, **Kafka+MongoDB**, **MongoDB**, **Docker**, **Kubernetes**, **Redis**, **DuckDB**, **Neo4j**, **GitHub Actions**, **TypeScript**, **React.js**, **FastAPI**, **TransferAgent**, **Deepgram**. NEVER bold: generic language names (Python, R, SQL, Java, C++), technology categories (LLM, NLP, RAG, CI/CD — these are categories, not named products; bold the specific model/tool instead e.g. **GPT-4o** not **LLM**), compliance terms (ACID-compliant, HIPAA-compliant, hallucination-free), metrics/counts (95%, 45M, 15pp), outcome phrases (zero data loss, outperforming ReAct), patterns (dead-letter queue).',
    '- SEMICOLONS: never use — replace ; with a comma or clause connector (with/for/via/while).',
    '- ADJECTIVE PAIRS: use "and" not comma — ✓ "reproducible and auditable" ✗ "reproducible, auditable".',
    '',
    'DOMAIN VOICE — apply this framing style to all bullets you write:',
    domainVoice,
    '',
    'METHOD — Google XYZ format: "Accomplished [X outcome] as measured by [Y numeric metric], by doing [Z methods]."',
    '-> write: [verb] [X using the company\'s exact language from the JD] achieving **[Y metric]**; [Z: mirror JD\'s exact tool/skill/method names verbatim].',
    'ATS KEYWORD RULE: if the JD says "user research automation", use that exact phrase in the bullet — not "automated research workflows". Mirror company vocabulary at the word level.',
    '6-SECOND RECRUITER TEST: each bullet must survive a recruiter scanning 200 resumes in 6 seconds. Lead with the highest-impact outcome. Make the **bold metric** impossible to miss. Use company-exact language so the bullet triggers keyword recognition instantly.',
    'WORD COUNT: each bullet MUST be 25-35 words. Under 25 words = invalid — extend by adding specific technical detail about HOW the work was done: the algorithm chosen, the data scale, the architecture decision, the constraint solved. Only list tool names that were actually used in this specific work. Do not pad with unearned tool names or JD keywords.',
    'METRIC PRESERVATION: all metrics MUST contain a digit. Convert non-numeric metrics: "sub-second" → "<500ms", "thousands" → "5,000+", "hundreds" → "200+". Bold the most impactful numeric metric.',
    'EXAMPLE EXPANSION: short bullet "Engineered LLM query interface; DuckDB, Redis." (7 words) = INVALID. Expand: "Engineered LLM-powered natural-language fleet query interface achieving **sub-second response latency**; DuckDB analytical SQL, Redis caching, React frontend." (25 words) = VALID.',
    'If no vault metric exists, invent one only as last resort — prefer tool count, dataset size, or team scope.',
    '',
    'BULLET SELECTION STRATEGY: (1) Directly JD-relevant bullets first — these use the company\'s exact vocabulary. (2) Then tangentially related bullets — same skill domain, overlapping tools, adjacent problem space — also rewritten with JD\'s exact terms where applicable. All bullets must be true to actual experience; never fabricate.',
    'SCORING GATE: before outputting, mentally score each bullet: does it contain ≥2 of the top 15 JD terms? Is the metric numeric and bold? Does it pass the 6-second recruiter scan? Rewrite any bullet that fails.',
    'For EXPERIENCE entries: select 4-5 bullets using above strategy.',
    'For TECHNICAL PROJECT entries: select 2-3 bullets using above strategy.',
    'For LEADERSHIP entries: select 1-2 bullets using above strategy.',
    'Only drop a bullet if it shares zero skills, tools, or domain overlap with the JD.',
    '',
    'SELF-CHECK — verify every bullet before outputting:',
    '  ✓ 25–35 words (count carefully — under 25 = extend with tool/library names; over 35 = trim)',
    '  ✓ First word is an action verb from the approved list',
    '  ✓ Contains at least one digit (numeric metric)',
    '  ✓ Single most-impactful metric is in **double asterisks** — no other metric bolded',
    '  ✓ No banned term: ' + BANNED_TERMS,
    '  ✓ ≥2 of the top 15 JD terms appear verbatim in the bullet',
    '  Rewrite any failing bullet now, before outputting.',
    '',
    'OUTPUT — return ONLY === blocks. No tables. No summaries. No preamble. No commentary. Any text before the first === line = invalid output.',
    '',
    'DATES: The input section header contains a date range as its last | segment (e.g. "| May 2025 – Present"). Copy it VERBATIM into your output section header. Never drop, alter, or guess dates.',
    '',
    'EXACT FORMAT (include dates in header) — match this bullet style exactly:',
    '=== EXPERIENCE: Leidos | Software Engineer Intern | May 2025 – Present ===',
    ...(DOMAIN_FORMAT_EXAMPLES[domainKey] || DOMAIN_FORMAT_EXAMPLES.SWE_General),
    '',
    '=== TECHNICAL PROJECTS: Self-Improving LLM Agent ===',
    '- Architected failure-driven self-improvement loop outperforming ReAct **15pp** on **5,000+** tasks via LLM-as-judge harness.',
    '',
    'Start your response with "=== " — the first character must be "=".',
  ].join('\n');
}


// -- Prompt: LaTeX formatter (Call 2, --tex-out path) ----------------------
// The governing specs are injected verbatim rather than paraphrased into a
// one-line voice string.

function promptFormatTex(bulletsText, techSection, eduLines, kwList, role, company, selectedCourses, datesRef, selectedEntries, domainVoice, bucket) {
  const reqSections = { EXPERIENCE: [], 'TECHNICAL PROJECTS': [], LEADERSHIP: [] };
  if (selectedEntries) {
    for (const e of selectedEntries) {
      const label = e.header.replace(/\s*[|]\s*.*/g, '').replace(/\*\*/g, '').trim();
      if (reqSections[e.section]) reqSections[e.section].push(label);
    }
  }
  const reqChecklistLines = ['REQUIRED ENTRIES CHECKLIST — ALL of these MUST appear in output:'];
  for (const [sec, labels] of Object.entries(reqSections)) {
    if (labels.length) reqChecklistLines.push('  ' + sec + ' (' + labels.length + ' entries): ' + labels.map((l, i) => '[' + (i + 1) + '] ' + l).join(', '));
  }

  return [
    'You are a resume typesetter. Output ONLY LaTeX — no preamble, no commentary, no markdown fences.',
    '',
    reqChecklistLines.join('\n'),
    '',
    'Target: ' + role + ' at ' + company,
    'Domain bucket: ' + bucket,
    '',
    'JD KEYWORDS (mirror these exact terms in bullets, skills rows, and project text):',
    kwList,
    '',
    '=====================================================================',
    'GOVERNING SPEC 1 — BULLET_FORMAT_SPEC.md (printed-output sections)',
    '=====================================================================',
    bulletSpecSections(),
    '',
    '=====================================================================',
    'GOVERNING SPEC 2 — DOMAIN_LANGUAGE_SPEC.md for bucket ' + bucket,
    'Apply domain rules FIRST, then BULLET_FORMAT_SPEC on top.',
    '=====================================================================',
    domainSpecSection(bucket),
    '',
    '=====================================================================',
    'DOMAIN VOICE (condensed)',
    '=====================================================================',
    domainVoice,
    '',
    '=====================================================================',
    macroContract(bucket),
    '=====================================================================',
    '',
    'CONDENSED BULLETS INPUT (each bullet goes under its === SECTION: ENTRY === header):',
    bulletsText,
    '',
    'DATES REFERENCE — use EXACTLY these dates (never guess or substitute):',
    datesRef || '(none)',
    '',
    'EDUCATION INPUT (raw vault):',
    eduLines.join('\n'),
    '',
    'Degree: use "Bachelor of Science in Computer Science and Biology" ONLY if the JD mentions biology, genomics, bioinformatics, clinical, health, or biomedical. Otherwise "Bachelor of Science in Computer Science".',
    selectedCourses
      ? 'Coursework — primary (JD-matched, include ALL): ' + selectedCourses.primary.join(', ') +
        (selectedCourses.fill.length ? ' | fill (only if space allows): ' + selectedCourses.fill.join(', ') : '')
      : 'Coursework: list all JD-relevant courses from EDUCATION INPUT.',
    'Coursework must come from EDUCATION INPUT only. Never invent a course to match a JD requirement.',
    '',
    'PRE-BUILT SKILLS ROWS (convert each "**Category:** items" line into a \\textbf{Category}{: items} row, content verbatim):',
    techSection,
    '',
    'BULLET RULES (validator rejects the build on violation):',
    '- Copy each bullet from the condensed input. Fix ONLY format violations, do not rephrase otherwise.',
    '- Each bullet starts with an approved action verb: ' + SPEC_ACTION_VERBS.join(', ') + '.',
    '- Each bullet contains at least one metric with a digit.',
    '- No semicolons in bullets (§11.4). Connect clauses with a comma or a period.',
    '- Bullet length: follow the word band in the DOMAIN spec above for this bucket.',
    '- BULLET COUNT CAPS (page-fit constraint — enforce exactly):',
    '  • EXPERIENCE primary entry (highest JD score): up to 4 bullets',
    '  • EXPERIENCE other entries: 1-2 bullets each',
    '  • PROJECTS: exactly 1 bullet per project',
    '  • LEADERSHIP: exactly 1 bullet per entry',
    '',
    'SELF-CHECK before outputting:',
    '  ✓ Output starts with "%%-----------EDUCATION-----------" — nothing before it',
    '  ✓ No \\documentclass, no \\usepackage, no \\newcommand, no \\begin{document}, no \\end{document}',
    '  ✓ Every & % # _ inside a macro argument is backslash-escaped',
    '  ✓ No ** or * markdown anywhere — bold is \\textbf{}, italic is \\textit{}',
    '  ✓ Every \\resumeItemListStart has a matching \\resumeItemListEnd',
    '  ✓ Every entry in the REQUIRED ENTRIES CHECKLIST is present — verify each [N] by name',
    '  ✓ Every bullet starts with an approved action verb and carries a digit metric',
    '  ✓ No banned term from GOVERNING SPEC 1 §11.2 appears in any bullet',
    '',
    'STOP after the last leadership entry. No summary, no notes, no closing commentary.',
  ].join('\n');
}


// -- Prompt: LaTeX repair pass (only runs when validateTex reports errors) --

function promptRepairTex(texBody, errors, bucket) {
  return [
    'The LaTeX resume body below failed validation. Fix ONLY the listed violations.',
    'Do not restructure, do not reorder entries, do not rewrite bullets that are not named.',
    '',
    'VIOLATIONS:',
    errors.map(e => '  - ' + e).join('\n'),
    '',
    'FIX RULES:',
    '- banned term: replace that word with plain technical wording. Do not delete the bullet.',
    '- semicolon: split into two clauses joined by a comma, or end the clause with a period.',
    '- unescaped character: backslash-escape it (\\& \\% \\# \\_).',
    '- unbalanced list macros: add the missing \\resumeItemListEnd or \\resumeSubHeadingListEnd.',
    '- missing section: add the section using the shape from the contract.',
    '',
    macroContract(bucket),
    '',
    'CURRENT BODY:',
    texBody,
    '',
    'Output ONLY the corrected LaTeX body, starting at "%%-----------EDUCATION-----------". No commentary.',
  ].join('\n');
}


// -- Prompt: recruiter review pass (Call 3) --------------------------------

function promptRecruiterReview(resumeMd, jdText, vaultContext, domainVoice) {
  return [
    'Act as an internal recruiter who just received 200 resumes for this role. You have 6 seconds per resume, tell me exactly why you\'d put mine in the yes, maybe or no pile - then rewrite it if necessary to land in the yes pile every time. but make sure not to hallucinate any experience and makes sure any point you add is defensible by my experience in the vault.',
    '',
    'CRITICAL NON-HALLUCINATION CONSTRAINT: Every bullet point in your rewrite must be directly defensible by one of the vault entries provided above. Do not add experience, tools, metrics, or claims that do not appear in the vault. If a bullet cannot be strengthened without hallucinating, leave it unchanged.',
    '',
    'JOB DESCRIPTION:',
    jdText,
    '',
    '---',
    '',
    'VAULT ENTRIES (source of truth — every strengthened bullet must trace to one of these):',
    vaultContext,
    '',
    '---',
    '',
    'RESUME TO REVIEW:',
    resumeMd,
    '',
    '---',
    '',
    'OUTPUT FORMAT (two parts, in this order):',
    '1. VERDICT: One line — "VERDICT: YES pile", "VERDICT: MAYBE pile", or "VERDICT: NO pile" — followed by a one-sentence reason.',
    '2. REVISED RESUME: The full revised resume markdown in exactly the same format as the input resume.',
    '   - If already YES pile: copy with only targeted strengthening where vault evidence directly supports it.',
    '   - If MAYBE or NO: rewrite bullets to land in the YES pile using only vault-supported content.',
    '   - Maintain all section headers, formatting conventions, contact info, and date formats exactly.',
    '   - Never add bullets, tools, metrics, or claims not present in the vault entries above.',
    `   - Start the resume section with "# ${require('./latex_contract').CONTACT.name}" on its own line.`,
    '   - DOMAIN VOICE — every rewritten bullet must match this style: ' + (domainVoice || PROFESSION_VOICE.SWE_General),
    '   - BANNED TERMS — never use any of these in any bullet: ' + BANNED_TERMS + '.',
  ].join('\n');
}

function promptReviewBullets(bulletsText) {
  return [
    'Review these condensed resume bullets. Fix ONLY violations. Return ONLY corrected bullets in the exact === SECTION: HEADER === block format. No preamble, no commentary.',
    '',
    'Rules — fix any bullet that violates:',
    '- Exceeds 35 words → shorten to ≤ 35 words',
    '- Does not start with an action verb → rewrite opening with one of: ' + ACTION_VERBS,
    '- No metric (number, %, time delta, count, score) → add one',
    '- Most impactful metric not in **double asterisks** → wrap it',
    '- Contains banned term → remove: ' + BANNED_TERMS,
    '',
    'If bullet already correct, copy it exactly as-is.',
    '',
    'BULLETS TO REVIEW:',
    bulletsText,
  ].join('\n');
}

// -- Call 1 output sanitization + validation -------------------------------

function sanitizeBullets(raw) {
  const lines = raw.split('\n');
  const firstHeader = lines.findIndex(l => l.startsWith('=== '));
  const trimmed = firstHeader > 0 ? lines.slice(firstHeader).join('\n') : raw;
  const hasHeader = /^=== .+ ===/m.test(trimmed);
  const hasBullet = /^- .+/m.test(trimmed);
  if (!hasHeader || !hasBullet) {
    throw new Error(
      'Call 1 output failed validation -- no bullet blocks found.\n' +
      'Raw output (first 600 chars):\n' + raw.slice(0, 600)
    );
  }
  return enforceFormatRules(trimmed.trim());
}

function validateBullets(bulletsText) {
  const violations = [];
  const bannedList = BANNED_TERMS.split(', ');
  for (const line of bulletsText.split('\n')) {
    if (!line.startsWith('- ')) continue;
    const text = line.slice(2);
    const words = text.replace(/\*\*/g, '').split(/\s+/).filter(Boolean);
    const firstWord = (words[0] || '').toLowerCase().replace(/[^a-z]/g, '');
    if (words.length > 35) violations.push(`>35w (${words.length}): "${text.slice(0, 55)}"`);
    if (words.length < 25) violations.push(`<25w (${words.length}): "${text.slice(0, 55)}"`);
    if (!ACTION_VERB_SET.has(firstWord)) violations.push(`Non-action verb ("${firstWord}"): "${text.slice(0, 55)}"`);
    if (!/\d/.test(text))          violations.push(`No digit/metric: "${text.slice(0, 55)}"`);
    if (!/\*\*[^*]+\*\*/.test(line)) violations.push(`No bold metric (**): "${text.slice(0, 55)}"`);
    if (/;/.test(text)) violations.push(`Semicolon in bullet (§11.4): "${text.slice(0, 55)}"`);
    for (const term of bannedList) {
      if (text.toLowerCase().includes(term.trim())) violations.push(`Banned term "${term.trim()}": "${text.slice(0, 40)}"`);
    }
  }
  return violations;
}

// -- CLI ---------------------------------------------------------------------

const argv = process.argv.slice(2);
const get  = f => { const i = argv.indexOf(f); return i !== -1 ? argv[i + 1] : null; };

const jdFile     = get('--jd-file');
const jdInline   = get('--jd');
const company    = get('--company');
const role       = get('--role');
const texOut     = get('--tex-out');
const bulletsOut = get('--bullets-out');
const useGemmaCall1 = argv.includes('--call1-gemma');

if ((!jdFile && !jdInline) || !company || !role || !texOut) {
  console.error([
    '',
    'Usage: node generate_jd_md.js \\',
    '  --jd-file /path/to/jd.txt  (or --jd "inline text") \\',
    '  --company "Company Name" --role "Role Title" \\',
    '  --tex-out /path/to/output.tex    (LaTeX output; required) \\',
    '  [--bullets-out /path/to/bullets.md]',
    '',
  ].join('\n'));
  process.exit(1);
}

const jdText = jdFile ? fs.readFileSync(jdFile, 'utf8') : jdInline;

console.log('\nGenerating JD-tailored resume (Approach A: vault parse -> bullets -> format)');
console.log('  Company: ' + company + ' | Role: ' + role);
const _t0 = Date.now();
const _s = t => ((Date.now() - t) / 1000).toFixed(1) + 's';
let _ts;

_ts = Date.now();
console.log('  [1/4] Parsing master vault...');
const { entries, techLines, eduLines } = parseVault(fs.readFileSync(VAULT_PATH, 'utf8'));
console.log('        ' + entries.length + ' entries parsed (' + _s(_ts) + ')');

_ts = Date.now();
console.log('  [2/4] Scoring entries by JD keywords...');
const kws      = jdKeywords(jdText);
const selected = selectTopEntries(entries, kws);
console.log('        ' + selected.length + ' entries selected:');
selected.forEach(e =>
  console.log('          [' + e.section + '] ' + e.header.slice(0, 55) + ' (score=' + e.score + ')')
);
console.log('        → ' + _s(_ts));

(async () => {
console.log('  [4/4] Formatting full resume (Claude call 2)...');
const selectedCourses = selectCoursework(eduLines, kws);
if (selectedCourses) {
  console.log('        Coursework primary (' + selectedCourses.primary.length + '): ' + selectedCourses.primary.join(', '));
  if (selectedCourses.fill.length) console.log('        Coursework fill (' + selectedCourses.fill.length + '): ' + selectedCourses.fill.join(', '));
}
const rankedTechRows = rankTechRows(techLines, kws);
const datesRef = selected
  .filter(e => e.period)
  .map(e => '- ' + e.header.split(/\s*\|\s*/)[0].trim() + ': ' + e.period)
  .join('\n');
console.log('        Dates reference:\n' + (datesRef || '(none)'));

const _domainBucket = classifyJdBucket(jdText, role);
console.log('        Domain bucket → ' + _domainBucket + ' (' + (PROFESSION_VOICE[_domainBucket] || PROFESSION_VOICE.SWE_General).slice(15, 45) + '...)');

// [3/4] bullet condensing + [3.5/4] TECHNOLOGIES run concurrently -- independent Haiku calls, no shared inputs
let bullets, techSection;
{
  const _tBullets = Date.now();
  const _tTech = Date.now();
  console.log('  [3/4]+[3.5/4] Condensing bullets + generating TECHNOLOGIES (Haiku, parallel)...');

  async function getBullets() {
    // Cache key: hash of selected entry content + sorted JD keywords -- stable across re-runs for same JD+vault
    const CACHE_FILE = path.join(__dirname, 'outputs', '.call1_cache.json');
    const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
    const cacheKey = crypto.createHash('md5')
      .update(selected.map(e => e.header + e.bullets.join('')).join('|') + '|' + kws.slice().sort().join(','))
      .digest('hex');
    let cache = {};
    try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (_) {}
    const cached = cache[cacheKey];
    if (cached && (Date.now() - cached.ts < CACHE_TTL_MS)) {
      console.log('        [3/4] Cache hit — skipping Haiku call 1.');
      return cached.bullets;
    }
    let result;
    for (let _attempt = 1; _attempt <= 3; _attempt++) {
      try {
        result = sanitizeBullets(await callClaudeAsync(promptCondense(selected, jdText, role, company, PROFESSION_VOICE[_domainBucket] || PROFESSION_VOICE.SWE_General, _domainBucket), 'claude-haiku-4-5-20251001'));
        break;
      } catch (e) {
        if (_attempt === 3) throw e;
        console.log('        [3/4] Attempt ' + _attempt + ' failed: ' + e.message.split('\n')[0] + ' — retrying...');
      }
    }
    cache[cacheKey] = { bullets: result, ts: Date.now() };
    for (const k of Object.keys(cache)) {
      if (Date.now() - cache[k].ts > CACHE_TTL_MS) delete cache[k];
    }
    try {
      fs.mkdirSync(path.join(__dirname, 'outputs'), { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
    } catch (_) {}
    console.log('        [3/4] Haiku call 1 done (' + _s(_tBullets) + ')');
    return result;
  }

  async function getTechSection() {
    const TECH_CACHE_FILE = path.join(__dirname, 'outputs', '.tech_cache.json');
    const techCacheKey = crypto.createHash('md5').update(JSON.stringify(rankedTechRows) + '|' + kws.slice().sort().join(',')).digest('hex');
    let techCache = {};
    try { techCache = JSON.parse(fs.readFileSync(TECH_CACHE_FILE, 'utf8')); } catch (_) {}
    const TECH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
    const techCached = techCache[techCacheKey];
    let raw;
    if (techCached && (Date.now() - techCached.ts < TECH_TTL_MS)) {
      console.log('        [3.5/4] Cache hit — skipping TECHNOLOGIES Haiku.');
      raw = techCached.techSection;
    } else {
      raw = await callClaudeAsync(promptTech(rankedTechRows, kws.join(', ')), 'claude-haiku-4-5-20251001');
      techCache[techCacheKey] = { techSection: raw, ts: Date.now() };
      for (const k of Object.keys(techCache)) {
        if (Date.now() - techCache[k].ts > TECH_TTL_MS) delete techCache[k];
      }
      try {
        fs.mkdirSync(path.join(__dirname, 'outputs'), { recursive: true });
        fs.writeFileSync(TECH_CACHE_FILE, JSON.stringify(techCache, null, 2), 'utf8');
      } catch (_) {}
    }
    console.log('        [3.5/4] TECHNOLOGIES done (' + _s(_tTech) + ')');
    return raw.trim();
  }

  [bullets, techSection] = await Promise.all([getBullets(), getTechSection()]);

  // Log violations for visibility; Call 2 will fix them inline (no separate correction pass)
  const violations = validateBullets(bullets);
  if (violations.length > 0) {
    console.log('        ' + violations.length + ' bullet violation(s) — Call 2 will fix inline:');
    violations.forEach(v => console.log('          ! ' + v));
  }
}

if (bulletsOut) {
  fs.mkdirSync(path.dirname(path.resolve(bulletsOut)), { recursive: true });
  fs.writeFileSync(bulletsOut, bullets, 'utf8');
  console.log('        Bullets -> ' + bulletsOut);
}

const _domainVoice = PROFESSION_VOICE[_domainBucket] || PROFESSION_VOICE.SWE_General;

// ── LaTeX-direct path ──────────────────────────────────────────────────────
// The formatter emits the document body; latex_contract.js supplies the preamble
// and validates before anything reaches tectonic. Violations that used to surface
// only at compile time (banned terms, unescaped &, unbalanced lists) are repaired
// here, where the condensed bullets are still in context.
if (texOut) {
  const stripFences = s => String(s)
    .replace(/^\s*```(?:latex|tex)?\s*\n/, '')
    .replace(/\n```\s*$/, '')
    .trim();

  _ts = Date.now();
  let texBody = stripFences(callClaude(
    promptFormatTex(bullets, techSection, eduLines, kws.join(', '), role, company, selectedCourses, datesRef, selected, _domainVoice, _domainBucket),
    'claude-sonnet-4-6'
  ));
  console.log('  [4/5] Sonnet LaTeX format → ' + _s(_ts));

  const vaultCtxTex = selected.map(e =>
    '[' + e.section + ': ' + e.header.split(/\s*\|\s*/)[0].trim() + ']\n' +
    e.bullets.map(b => '- ' + b).join('\n')
  ).join('\n\n');

  _ts = Date.now();
  console.log('  [5/5] Recruiter review pass (LaTeX, Sonnet call 3)...');
  const _revRaw = callClaude([
    promptRecruiterReview(texBody, jdText, vaultCtxTex, _domainVoice),
    '',
    'FORMAT OVERRIDE — the resume above is LaTeX, not markdown.',
    'The LaTeX structure is FROZEN. You may change bullet wording only.',
    'Do not add, remove, or reorder any macro, \\section, \\vspace, or list delimiter.',
    'Bold is \\textbf{...}; never emit ** markdown.',
    'Escape & % # _ as \\& \\% \\# \\_ inside every macro argument.',
    'Return the full corrected LaTeX body starting at "%%-----------EDUCATION-----------", then stop.',
  ].join('\n'), 'claude-sonnet-4-6');

  const _revVerdict = (_revRaw.match(/^VERDICT:\s*(.+?)(?:\n|$)/m) || [])[1];
  console.log('  [5/5] Recruiter verdict: ' + (_revVerdict ? _revVerdict.trim() : '(verdict not found)'));
  console.log('  [5/5] Call 3 → ' + _s(_ts));

  const _revStart = _revRaw.indexOf('%%-----------EDUCATION-----------');
  if (_revStart !== -1) texBody = stripFences(_revRaw.slice(_revStart));
  else console.warn('  ⚠  Call 3 did not return a LaTeX body — using Call 2 output.');

  let tex = assembleTex(texBody);
  let { errors, warnings, bulletCount } = validateTex(tex, _domainBucket, path.basename(texOut));

  for (let attempt = 1; attempt <= 2 && errors.length > 0; attempt++) {
    console.log('  [repair ' + attempt + '/2] ' + errors.length + ' error(s):');
    errors.slice(0, 8).forEach(e => console.log('      ✗ ' + e));
    _ts = Date.now();
    const fixed = stripFences(callClaude(promptRepairTex(texBody, errors, _domainBucket), 'claude-sonnet-4-6'));
    const start = fixed.indexOf('%%-----------EDUCATION-----------');
    texBody = start !== -1 ? fixed.slice(start) : fixed;
    tex = assembleTex(texBody);
    ({ errors, warnings, bulletCount } = validateTex(tex, _domainBucket, path.basename(texOut)));
    console.log('  [repair ' + attempt + '/2] → ' + _s(_ts) + ', ' + errors.length + ' error(s) left');
  }

  warnings.forEach(w => console.warn('  ⚠  ' + w));

  fs.mkdirSync(path.dirname(path.resolve(texOut)), { recursive: true });
  fs.writeFileSync(texOut, tex, 'utf8');
  console.log('  Resume LaTeX -> ' + texOut + ' (' + bulletCount + ' bullets, total: ' + _s(_t0) + ')');

  if (errors.length > 0) {
    console.error('\n  ✗ ' + errors.length + ' unresolved validation error(s) after 2 repair passes:');
    errors.forEach(e => console.error('      ' + e));
    console.error('  .tex written anyway for manual edit. Compile will likely fail.\n');
    process.exit(1);
  }
  console.log('');
  return;
}
})().catch(err => {
  console.error(err);
  process.exit(1);
});
