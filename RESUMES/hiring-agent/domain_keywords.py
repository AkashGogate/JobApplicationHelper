"""
Domain keyword clusters for ATS simulation.

Three tiers per domain — mirrors how real ATS systems weight terms:
  critical (3x)     : must-have; absence is a red flag
  important (2x)    : strong signal; presence boosts score significantly
  nice_to_have (1x) : differentiator; presence is a bonus

Scoring: weighted_matches / weighted_total × 100 → percentage (0–100)
"""

DOMAIN_CLUSTERS = {
    "swe": {
        "label": "Software Engineering",
        "critical": [
            "python", "java", "c++", "javascript", "typescript",
            "data structures", "algorithms", "rest api", "git",
            "system design", "sql", "testing", "debugging",
            "object-oriented", "backend",
        ],
        "important": [
            "react", "node.js", "docker", "kubernetes", "aws",
            "postgresql", "redis", "ci/cd", "microservices", "linux",
            "agile", "scrum", "code review", "unit test", "api design",
            "multithreading", "concurrency", "performance", "scalability",
        ],
        "nice_to_have": [
            "graphql", "kafka", "grpc", "terraform", "golang", "rust",
            "elasticsearch", "mongodb", "websocket", "serverless",
            "open source", "leetcode", "competitive programming",
        ],
    },

    "aiml": {
        "label": "AI / Machine Learning",
        "critical": [
            "python", "machine learning", "deep learning", "neural network",
            "pytorch", "tensorflow", "scikit-learn", "model training",
            "data preprocessing", "feature engineering", "nlp",
            "computer vision", "gradient descent", "backpropagation",
        ],
        "important": [
            "llm", "transformer", "hugging face", "fine-tuning", "rag",
            "langchain", "vector database", "embedding", "cuda", "gpu",
            "numpy", "pandas", "matplotlib", "model evaluation",
            "hyperparameter tuning", "cross-validation", "classification",
            "regression", "clustering", "reinforcement learning",
        ],
        "nice_to_have": [
            "mlflow", "weights and biases", "wandb", "onnx", "triton",
            "diffusion model", "generative ai", "stable diffusion",
            "prompt engineering", "quantization", "distillation",
            "a/b testing", "production ml", "model serving",
        ],
    },

    "fintech": {
        "label": "FinTech / Quantitative Finance",
        "critical": [
            "python", "sql", "financial modeling", "data analysis",
            "risk", "portfolio", "statistics", "probability",
            "time series", "quantitative", "trading", "market data",
        ],
        "important": [
            "pandas", "numpy", "scipy", "r", "bloomberg", "excel",
            "derivatives", "options", "fixed income", "equity",
            "backtesting", "alpha", "sharpe ratio", "volatility",
            "regression", "monte carlo", "payment", "api integration",
            "compliance", "fraud detection",
        ],
        "nice_to_have": [
            "quantlib", "c++", "java", "algorithmic trading",
            "market microstructure", "high frequency", "factor model",
            "risk management", "var", "stress testing", "kyc", "aml",
            "blockchain", "smart contract", "defi",
        ],
    },

    "compbio": {
        "label": "Computational Biology / Bioinformatics",
        "critical": [
            "python", "r", "bioinformatics", "genomics", "sequence",
            "alignment", "blast", "statistics", "biology", "data analysis",
            "pipeline", "bash", "linux",
        ],
        "important": [
            "biopython", "bioconductor", "gatk", "samtools", "bedtools",
            "rna-seq", "single-cell", "seurat", "scanpy", "variant calling",
            "genome assembly", "proteomics", "phylogenetics",
            "machine learning", "clustering", "dimensionality reduction",
            "nextflow", "snakemake", "jupyter",
        ],
        "nice_to_have": [
            "crispr", "gwas", "epigenomics", "metagenomics", "structural biology",
            "protein folding", "alphafold", "molecular dynamics", "ncbi",
            "pdb", "uniprot", "geo", "tcga", "drug discovery",
        ],
    },

    "healthtech": {
        "label": "HealthTech / Clinical Informatics",
        "critical": [
            "python", "sql", "hl7", "fhir", "ehr", "hipaa",
            "clinical data", "healthcare", "patient", "interoperability",
        ],
        "important": [
            "emr", "epic", "cerner", "dicom", "medical imaging",
            "machine learning", "nlp", "clinical nlp", "icd", "cpt",
            "snomed", "loinc", "de-identification", "data governance",
            "telehealth", "remote monitoring", "ios", "android",
            "react native", "health informatics",
        ],
        "nice_to_have": [
            "fda", "clinical trials", "randomized controlled trial",
            "biostatistics", "survival analysis", "kaplan-meier",
            "wearable", "iot", "sensor data", "digital health",
            "population health", "precision medicine", "genomics",
        ],
    },

    "general": {
        "label": "General Software Engineering",
        "critical": [
            "python", "javascript", "java", "git", "sql",
            "problem solving", "teamwork", "communication",
            "api", "testing", "linux", "data structures",
        ],
        "important": [
            "react", "node.js", "html", "css", "docker",
            "aws", "agile", "scrum", "rest", "database",
            "object-oriented", "debugging", "version control",
            "collaboration", "documentation", "open source",
        ],
        "nice_to_have": [
            "machine learning", "cloud", "kubernetes", "ci/cd",
            "mobile", "ios", "android", "typescript", "golang",
            "system design", "architecture", "mentoring", "leadership",
        ],
    },

    "infrastructure": {
        "label": "Infrastructure / Distributed Systems",
        "critical": [
            "distributed systems", "kubernetes", "docker", "kafka", "linux",
            "python", "ci/cd", "aws", "microservices", "system design",
            "sql", "networking", "monitoring",
        ],
        "important": [
            "terraform", "prometheus", "grafana", "redis", "mongodb",
            "postgresql", "service mesh", "istio", "load balancing",
            "fault tolerance", "observability", "incident response",
            "golang", "rust", "message queue", "event-driven", "caching",
            "scalability", "throughput", "latency",
        ],
        "nice_to_have": [
            "helm", "ansible", "argocd", "s3", "cdn", "grpc", "etcd",
            "sre", "slo", "chaos engineering", "capacity planning",
            "on-call", "dead-letter", "idempotent", "sharding",
        ],
    },

    "fullstack": {
        "label": "Product / Full-Stack Engineering",
        "critical": [
            "javascript", "typescript", "react", "node.js", "rest api",
            "html", "css", "sql", "git", "frontend", "backend", "database",
        ],
        "important": [
            "next.js", "express", "tailwind", "redux", "graphql",
            "postgresql", "mongodb", "authentication", "responsive design",
            "component", "testing", "docker", "ci/cd", "api design",
            "state management", "session", "deployment",
        ],
        "nice_to_have": [
            "vue", "angular", "svelte", "figma", "accessibility",
            "websocket", "serverless", "vercel", "storybook", "cypress",
            "playwright", "jest", "web vitals", "server-side rendering",
        ],
    },

    "llm_agents": {
        "label": "LLM / Agent Systems",
        "critical": [
            "python", "llm", "prompt engineering", "rag", "agent",
            "evaluation", "embedding", "vector database", "api integration",
            "fine-tuning",
        ],
        "important": [
            "langchain", "langgraph", "openai", "anthropic", "claude",
            "hugging face", "transformer", "retrieval", "function calling",
            "tool use", "benchmark", "inference", "model serving",
            "pytorch", "semantic search", "agentic",
        ],
        "nice_to_have": [
            "llamaindex", "pinecone", "weaviate", "chroma", "faiss",
            "guardrail", "hallucination", "llm-as-judge", "chain-of-thought",
            "few-shot", "quantization", "ollama", "mcp", "structured output",
        ],
    },
}

DOMAIN_ALIASES = {
    "swe":        "swe",
    "software":   "swe",
    "aiml":       "aiml",
    "ai":         "aiml",
    "ml":         "aiml",
    "ai_ml":      "aiml",
    "fintech":    "fintech",
    "finance":    "fintech",
    "quant":      "fintech",
    "compbio":    "compbio",
    "bio":        "compbio",
    "research":   "compbio",
    "healthtech": "healthtech",
    "health":     "healthtech",
    "general":    "general",
    "infrastructure": "infrastructure",
    "infra":          "infrastructure",
    "platform":       "infrastructure",
    "sre":            "infrastructure",
    "devops":         "infrastructure",
    "distributed":    "infrastructure",
    "fullstack":      "fullstack",
    "full-stack":     "fullstack",
    "full_stack":     "fullstack",
    "frontend":       "fullstack",
    "web":            "fullstack",
    "product":        "fullstack",
    "llm_agents":     "llm_agents",
    "llm":            "llm_agents",
    "agents":         "llm_agents",
    "genai":          "llm_agents",
}
