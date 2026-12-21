/* Example lab content, shown until a data repository is connected. Dates are relative to now. */
(function () {
  "use strict";

  function make() {
    const now = Date.now();
    const at = (hoursAgo) => new Date(now - hoursAgo * 3600000).toISOString().slice(0, 19) + "Z";
    const rid = (hoursAgo, slug) => {
      const d = new Date(now - hoursAgo * 3600000);
      const p = (n) => String(n).padStart(2, "0");
      return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "-" + p(d.getUTCHours()) + p(d.getUTCMinutes()) + "-" + slug;
    };
    const md = (meta, body) => "---\n" + Object.entries(meta).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => k + ": " + v).join("\n") + "\n---\n\n" + body.trim() + "\n";
    const files = {};
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    files["lab.json"] = JSON.stringify({
      lab_name: "Potsis Lab", supervisor: "Prof. Potsis", core_cap: 192, max_cycles_per_day: 8,
      students: [
        { id: "inflow", name: "Inflow", role: "LES-DT v2 inflow for the ASCE 49-21 target exposures" },
        { id: "loads", name: "Loads", role: "LES-DT v2 structural cases and Cp datasets for the cVAE" },
        { id: "benchmarks", name: "Benchmarks", role: "LES-DT benchmark and case-study library for the book" },
      ],
    });

    function usage(sid, limitHits) {
      const lines = [];
      let cycle = 0;
      for (let d = 13; d >= 0; d--) {
        const n = 2 + Math.floor(rnd() * 5);
        for (let k = 0; k < n; k++) {
          const h0 = d * 24 + 22 - k * 4 - rnd() * 2;
          if (h0 < 0.3) continue;
          cycle += 1;
          const dur = Math.round(300 + rnd() * 2100);
          lines.push({
            cycle, start: at(h0), end: at(h0 - dur / 3600), duration_s: dur, turns: Math.round(8 + rnd() * 40),
            input_tokens: Math.round(200 + rnd() * 900), output_tokens: Math.round(6000 + rnd() * 34000),
            cache_read_tokens: Math.round(80000 + rnd() * 900000), cache_write_tokens: Math.round(10000 + rnd() * 60000),
            cost_usd: +(0.2 + rnd() * 2.2).toFixed(2), outcome: rnd() < 0.05 ? "max_turns" : "ok",
            reasons: [["scheduled wake-up", "1 job(s) ended", "1 new message(s) from Prof. Potsis"][Math.floor(rnd() * 3)]],
          });
        }
      }
      for (const h0 of limitHits) {
        lines.push({ cycle: cycle + 1, start: at(h0), end: at(h0), duration_s: 4, turns: 0, input_tokens: 0, output_tokens: 0,
          cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0, outcome: "usage_limit", reasons: ["scheduled wake-up"],
          message: "Claude AI usage limit reached" });
      }
      lines.sort((a, b) => a.start.localeCompare(b.start));
      files["students/" + sid + "/usage.jsonl"] = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
      return cycle;
    }

    // ---------------------------------------------------------------- Inflow
    const iOn = rid(122, "onboarding-state-of-les-dt-v2-inflow-and-proposed-plan");
    const iRel = rid(50, "inflow-v2-0-released-it8-construction-montreal-cwt");
    const iIt9 = rid(3.2, "it9-time-stretch-2-4-closes-most-of-the-lux-gap");
    const iReq = rid(1.1, "paper-request-esdu-85020");
    const iCycles = usage("inflow", []);
    files["students/inflow/status.json"] = JSON.stringify({
      state: "waiting_jobs", headline: "it10 running on 192 cores; checking the near-ground Lux meanwhile",
      detail: "it10 keeps the it9 time stretch and lowers sigma_in by 4 % below 20 mm. Expected to finish in about 21 h. Reading ESDU material on Exposure C spectra while it runs.",
      heartbeat: at(0.07), host: "rorqual4", cycles_today: 3, max_cycles_per_day: 8, next_wake: at(-2.5), paused: false, cycle_no: iCycles,
    });
    files["students/inflow/reports/" + iOn + "/report.md"] = md({ title: "Onboarding: state of LES-DT v2 inflow and proposed plan", kind: "needs_you", date: at(122), cycle: 1, cluster: "rorqual" }, `
## What
Read the LES-DT v2 code (lesdt2/, scripts/) and the nine empty-domain iterations it0 to it8 in LES-DT1 and LES-DT2. Nothing was run.

| Run | Change | TI error | Lux median ratio |
|---|---|---|---|
| it2 | hybrid, zero-mean v and w | 10 to 20 % low near ground | 0.64 to 0.88 |
| it6 | coherence re-imposed | 2.7 % | 1.5 to 1.7 |
| it8 | time stretch 2.0, scaled sigma_in | 2.6 % | 0.94 |

## How
Compared the incident statistics at x = 1 m with the CWT target for each run, using the existing post_<name>/ outputs.

## Why
The plan for the ASCE 49-21 exposures should start from what it8 already achieves and from the open issues it left.

## Findings
- it8 meets the Montreal CWT target on U and TI. Lux is 0.70 to 0.79 of the target at 60 to 100 mm.
- Energy above $f_c = U / (2\\Delta)$ is set by the D23 grid, not by the inflow.
- Proposed exposures: ASCE 7 B, C and D at the 1:400 scale of the current meshes, with targets from ESDU 85020 and ASCE 49-21 section 3.

## Next
1. Package it8 as inflow-v2.0 (no runs).
2. Exposure C: three iterations on D23, 192 cores, 30 h each, about 17 300 core-hours in total.
`);
    files["students/inflow/reports/" + iRel + "/report.md"] = md({ title: "inflow-v2.0 released: it8 construction for the Montreal CWT exposure", kind: "progress", date: at(50), cycle: 9, cluster: "rorqual", release: "inflow-v2.0" }, `
## What
Release inflow-v2.0 in bench/releases/inflow-v2.0: code snapshot, parameter file montreal_cwt.json, README with the achieved profiles.

## How
Regenerated the it8 inflow from the release on a clean copy and compared it with the archived it8 inlet: identical to machine precision at all 22 control heights.

## Why
Loads and Benchmarks need a fixed, traceable inflow to start from.

## Findings
The release reproduces it8 exactly. Loads has started from it.

## Next
Exposure C target and it9.
`);
    files["students/inflow/reports/" + iIt9 + "/report.md"] = md({ title: "it9: time stretch 2.4 closes most of the Lux gap at 60 to 100 mm", kind: "progress", date: at(3.2), cycle: iCycles - 2, cluster: "rorqual", release: "inflow-v2.0" }, `
## What
Run DTv2_hyb_zm_s24_D23_it9 (job 31220418, 192 cores, 26.4 h). Empty domain D23, 12 s, statistics over 2 to 12 s at x = 1 m.

## How
Same construction as it8 with time_stretch 2.4 instead of 2.0. sigma_in unchanged.

## Why
In it8 Lux was 0.70 to 0.79 of the target at 60 to 100 mm. A longer time stretch should raise Lux without changing TI.

## Findings
- Lux median ratio 0.97 (it8 0.94); at 60 to 100 mm 0.88 to 0.93.
- TI mean absolute error 2.9 % (it8 2.6 %), U 2.0 %.
- Near ground (3 to 12 mm) Lux is still 1.3 to 2.1 times the target.

![Incident profiles, it9 vs target](inflow_it9_profiles.png)

![u-spectra at three heights](inflow_it9_spectra.png)

## Next
it10: keep the stretch, lower sigma_in by 4 % below 20 mm. 192 cores, 30 h.
`);
    files["students/inflow/reports/" + iIt9 + "/inflow_it9_profiles.png"] = { url: "demo/inflow_it9_profiles.png" };
    files["students/inflow/reports/" + iIt9 + "/inflow_it9_spectra.png"] = { url: "demo/inflow_it9_spectra.png" };
    files["students/inflow/reports/" + iReq + "/report.md"] = md({ title: "Paper request: ESDU 85020 (characteristics of atmospheric turbulence)", kind: "request", date: at(1.1), cycle: iCycles }, `
I need the ESDU 85020 spectra and length-scale relations to set the Exposure C targets above 200 mm. The open sources I found only quote parts of it. Could you attach the PDF? I keep working on it10 meanwhile.
`);
    files["students/inflow/thread/" + rid(118, "x").slice(0, 13) + "00-supervisor.md"] = md({ from: "supervisor", date: at(118), re: iOn },
      "Approved. Package inflow-v2.0 first, then start Exposure C. Keep every inflow figure named with the run name.");
    files["students/inflow/thread/" + rid(117.5, "x").slice(0, 13) + "30-agent.md"] = md({ from: "agent", date: at(117.5), re: iOn },
      "Understood. inflow-v2.0 is next, then Exposure C.");
    files["students/inflow/thread/" + rid(30, "x").slice(0, 13) + "00-supervisor.md"] = md({ from: "supervisor", date: at(30) },
      "Reminder: the it7 inlet in LES-DT2 stays where it is. Copy, never move.");
    files["students/inflow/jobs.json"] = JSON.stringify([
      { id: "30981552", name: "inflow__it8_release_check", cluster: "rorqual", state: "COMPLETED", cpus: 4, elapsed_s: 2700, core_hours: 3.0, submitted: at(56), end: at(55) },
      { id: "31220418", name: "inflow__DTv2_hyb_zm_s24_D23_it9", cluster: "rorqual", state: "COMPLETED", cpus: 192, elapsed_s: 95040, core_hours: 5068.8, submitted: at(36), end: at(4.5), note: "time_stretch 2.4" },
      { id: "31301977", name: "inflow__post_it9", cluster: "rorqual", state: "COMPLETED", cpus: 8, elapsed_s: 1980, core_hours: 4.4, submitted: at(4.4), end: at(3.8) },
      { id: "31310204", name: "inflow__DTv2_hyb_zm_s24_D23_it10", cluster: "rorqual", state: "RUNNING", cpus: 192, elapsed_s: 9000, core_hours: 480, submitted: at(2.9), note: "sigma_in -4 % below 20 mm" },
    ]);
    files["students/inflow/notebook.md"] = `# Inflow notebook

## Current state
it9 met U and TI and brought the Lux median ratio to 0.97. it10 is running. Exposure C targets wait for ESDU 85020.

## Plan
1. inflow-v2.0 release (done)
2. Exposure C: it9, it10, it11 on D23
3. Exposures B and D

## Decision log
- ${at(3).slice(0, 10)}: it10 lowers sigma_in by 4 % below 20 mm. Reason: near-ground TI 3 % high in it9. Decided by me.
- ${at(118).slice(0, 10)}: plan approved by Prof. Potsis.

## Run index
| Run | Job | Purpose | Status |
|---|---|---|---|
| it9 | 31220418 | time stretch 2.4 | done |
| it10 | 31310204 | near-ground sigma_in | running |
`;

    // ---------------------------------------------------------------- Loads
    const lOn = rid(110, "onboarding-cp-datasets-for-the-cvae-proposed-plan");
    const lRec = rid(20, "record-length-study-16-s-is-enough-for-rms-cp");
    const lAsk = rid(2.2, "approve-two-384-core-tpu-runs-0-and-45-deg");
    const lCycles = usage("loads", []);
    files["students/loads/status.json"] = JSON.stringify({
      state: "needs_you", headline: "Approve two 384-core TPU runs (0 and 45 deg)", paused: true, blocking_report: lAsk,
      heartbeat: at(0.2), host: "rorqual4", cycles_today: 2, max_cycles_per_day: 8, cycle_no: lCycles,
    });
    files["students/loads/reports/" + lOn + "/report.md"] = md({ title: "Onboarding: Cp datasets for the cVAE, proposed plan", kind: "needs_you", date: at(110), cycle: 1 }, `
## What
Read the TPU112A comparison scripts and results and the cVAE input loader in cvae_env.

## How
Listed the tap layouts, sampling rates and record lengths used so far.

## Why
The dataset settings must match what the cVAE expects: 1 kHz full-scale-equivalent sampling and 220 taps per model.

## Findings
The cVAE reads one NPZ per case with arrays cp (taps x samples), xyz and meta. TPU model 1:1:2 at 1:400 has 220 taps and matches the meshes we have.

## Next
Record-length study on one 192-core run, then two 384-core runs at 0 and 45 deg.
`);
    files["students/loads/reports/" + lRec + "/report.md"] = md({ title: "Record-length study: 16 s at model scale is enough for rms Cp", kind: "progress", date: at(20), cycle: lCycles - 3, cluster: "rorqual", release: "inflow-v2.0" }, `
## What
One 192-core run of the TPU building at 0 deg with inflow-v2.0, 40 s at model scale (job 31188020).

## How
Mean and rms Cp on all 220 taps for record lengths from 2 to 40 s.

## Why
The record length sets the cost of every dataset case.

## Findings
- rms Cp settles within 2 % of the 40 s value after 16 s on every tap.
- Mean Cp agrees with TPU within 0.1 on 93 % of taps.

![rms Cp against record length](loads_rms_convergence.png)

![Mean Cp, LES against TPU](loads_meancp_tpu.png)

## Next
Production runs at 20 s. Needs the 384-core mesh refinement around the roof corners (see next report).
`);
    files["students/loads/reports/" + lRec + "/loads_rms_convergence.png"] = { url: "demo/loads_rms_convergence.png" };
    files["students/loads/reports/" + lRec + "/loads_meancp_tpu.png"] = { url: "demo/loads_meancp_tpu.png" };
    files["students/loads/reports/" + lAsk + "/report.md"] = md({ title: "Approve two 384-core TPU runs (0 and 45 deg)", kind: "needs_you", date: at(2.2), cycle: lCycles, cluster: "rorqual", release: "inflow-v2.0" }, `
## What
Two runs of the TPU building with the refined roof-corner mesh (31.4 M cells), 0 and 45 deg, 20 s at model scale.

## How
384 cores each (2 nodes), 96 h walltime each: about 73 700 core-hours in total.

## Why
Peak Cp at the roof corners was 24 % low on the 192-core mesh. The refined mesh needs 2 nodes to finish in under 4 days.

## Findings
A 2 s test on the refined mesh ran at 4.6 h per simulated second on 384 cores.

## Next
Submit both on approval. Until then I prepare the dataset writer and check the 45 deg tap rotation.
`);
    files["students/loads/thread/" + rid(106, "x").slice(0, 13) + "00-supervisor.md"] = md({ from: "supervisor", date: at(106), re: lOn },
      "Good plan. Use inflow-v2.0 as soon as Inflow releases it.");
    files["students/loads/jobs.json"] = JSON.stringify([
      { id: "31188020", name: "loads__TPU112_0deg_rec40", cluster: "rorqual", state: "COMPLETED", cpus: 192, elapsed_s: 151200, core_hours: 8064, submitted: at(68), end: at(24) },
      { id: "31301001", name: "loads__TPU112_refined_test2s", cluster: "rorqual", state: "COMPLETED", cpus: 192, elapsed_s: 21600, core_hours: 1152, submitted: at(10), end: at(3.5), note: "short speed test" },
    ]);
    files["students/loads/notebook.md"] = "# Loads notebook\n\n## Current state\nWaiting for approval of the two 384-core runs.\n";

    // ---------------------------------------------------------------- Benchmarks
    const bOn = rid(100, "onboarding-benchmark-library-for-the-book");
    const bList = rid(26, "benchmark-list-agreed-six-cases");
    const bCycles = usage("benchmarks", [0.6, 30]);
    files["students/benchmarks/status.json"] = JSON.stringify({
      state: "reading", headline: "Reading Chapter 3 to match the book's figure style",
      detail: "Benchmark 01 (empty domain, inflow-v2.0) reruns from a clean copy. Writing its two-page text next.",
      heartbeat: at(0.15), host: "rorqual4", cycles_today: 4, max_cycles_per_day: 8, next_wake: at(-0.4), paused: false, cycle_no: bCycles,
      alert: { kind: "usage_limit", text: "Claude usage limit reached; retrying after the reset", since: at(0.6) },
    });
    files["students/benchmarks/reports/" + bOn + "/report.md"] = md({ title: "Onboarding: benchmark library for the book, proposed list", kind: "needs_you", date: at(100), cycle: 1 }, `
## What
Read Chapters 1 to 4 and the finished cases in LES-DT1, LES-DT2 and TPU112A.

## How
Matched each chapter's topics with cases that have reference data.

## Why
Each benchmark must support a chapter and have measured data to compare with.

## Findings
Six candidates have reference data. Two need new runs; four can reuse finished runs.

## Next
See the list in my next report after your comments.
`);
    files["students/benchmarks/reports/" + bList + "/report.md"] = md({ title: "Benchmark list agreed: six cases", kind: "progress", date: at(26), cycle: bCycles - 5 }, `
## What
The agreed benchmark list, with the chapter, reference data and cost of each.

## How
From the onboarding proposal and your comments of two days ago.

## Why
Fixes the scope of the library before any run.

## Findings
| # | Benchmark | Chapter | Reference | New run |
|---|---|---|---|---|
| 01 | Empty domain, Montreal CWT inflow | 2 | CWT incident flow | no |
| 02 | Empty domain, Exposure C | 2 | ESDU / ASCE 49-21 | after Inflow |
| 03 | TPU 1:1:2 building, 0 deg | 3 | TPU database | no |
| 04 | TPU 1:1:2 building, 45 deg | 3 | TPU database | from Loads |
| 05 | Montreal building group, 0 deg | 4 | Montreal WT | no |
| 06 | Mesh sensitivity D23 / D15 / D11 | 4 | it8 | yes, 192 cores |

## Next
Benchmark 01 write-up and clean rerun.
`);
    files["students/benchmarks/thread/" + rid(96, "x").slice(0, 13) + "00-supervisor.md"] = md({ from: "supervisor", date: at(96), re: bOn },
      "Add a mesh sensitivity case, readers will ask for it. Otherwise fine.");
    files["students/benchmarks/jobs.json"] = JSON.stringify([
      { id: "31250112", name: "benchmarks__b01_clean_rerun", cluster: "rorqual", state: "COMPLETED", cpus: 192, elapsed_s: 86400, core_hours: 4608, submitted: at(40), end: at(14) },
    ]);
    files["students/benchmarks/notebook.md"] = "# Benchmarks notebook\n\n## Current state\nList of six benchmarks agreed. 01 reruns cleanly.\n";

    return files;
  }

  window.LabDemo = make;
})();
