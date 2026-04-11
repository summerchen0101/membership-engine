CREATE TABLE public.billing_job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL,
  dry_run BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'completed',
  processed_count INTEGER NOT NULL DEFAULT 0,
  billed_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  report JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX billing_job_runs_started_at_idx ON public.billing_job_runs (started_at DESC);
CREATE INDEX billing_job_runs_source_idx ON public.billing_job_runs (source);
CREATE INDEX billing_job_runs_dry_run_idx ON public.billing_job_runs (dry_run);
