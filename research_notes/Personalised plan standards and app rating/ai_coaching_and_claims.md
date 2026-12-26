# AI coaching evidence, UK professional scope, and what the app may claim (as of 24 December 2026)

**How to read the sourcing.** This is not legal advice. Every finding carries one of two marks:
- **[Read]** = I read the primary page or paper text directly (PubMed Central, GOV.UK, NHS).
- **[Excerpt]** = the site could not be opened from this session (ASA, ICO, MHRA PDFs, CIMSPA, AfN, HCPC, Google Play, NICE, JMIR, MDPI, arXiv). The point comes from a search tool's excerpts and summary of that page. The link is the primary page, but check wording there before quoting it as verbatim or relying on a rule number.

## 1. When AI-written training and diet plans were tested against professional standards, what was right and what was wrong?

### Takeaway
AI plans are usually plausible, structured and broadly in line with guidelines for healthy adults. They fail in a consistent pattern: missing content, weak individualisation, missed contraindications in people with conditions, and calorie and macro figures that do not add up. Structured prompting and rule checks improve them a lot, but no good evidence shows that unsupervised use is safe or effective.

### Cited Findings

**Exercise: overall picture**
- Largest critical review (24 studies, 2,512 participants, searched to June 2025): safety flaws in 14 of 24 studies (58%), including contraindicated exercises for clinical populations. In head-to-head trials against human experts, AI plans were inferior in 5 of 6 for physiological adaptation. It classed advice as unsafe if it contained an absolute contraindication under ACSM guidance. — [Biology of Sport, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13343266/) [Read]
- Examples from that review: a high-intensity plan with heavy lifting for someone with diabetic retinopathy; "potentially unsafe" starting loads and heart-rate zones for an obese beginner; "higher health risks" for a person with a movement disorder. Counter-example: GPT-4's short activity prompts out-scored both lay people and health professionals on quality. — [Biology of Sport, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13343266/) [Read]
- Second systematic review (11 studies of therapeutic exercise, searched to June 2026): variable accuracy, frequent omissions, limited personalisation. Safety was formally assessed in only 5 of 11 studies. Certainty was rated **very low** for both accuracy and safety. Reported concerns: missing contraindications, too little attention to other conditions, limited adaptation to response, and reading level too high. — [JMIR, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13837437/) [Read]

**Exercise: individual studies**
- ChatGPT 3.5 against ACSM guidance for 26 populations: 41.2% comprehensive, 90.7% accurate, college reading level; 53% of the inaccuracies were about medical clearance, mostly *over*-recommending it. — original [JMIR Medical Education, 2024](https://mededu.jmir.org/2024/1/e51308) [Excerpt]; figures confirmed in [JMIR scoping review, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12520646/) [Read]
- Same team, ChatGPT-4o with a re-engineered prompt: 100% comprehensive and 99.6% accurate. It was harder to read (Flesch 16.0) and still overly conservative on medical clearance. — [Digital Health, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13886491/) [Read]
- GPT-4, five profiles with health conditions, expert-reviewed: generally safety-conscious, but imprecise for the person and "often prioritizing excessive safety over the effectiveness of training". — [Biology of Sport, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10955739/) [Read]
- Hypertrophy and strength plans (GPT-3.5 and Gemini, tested April 2024; 10 coaches, 27 criteria): moderate overall quality. The authors say expert supervision remains crucial. — [Biology of Sport, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12492345/) [Read]
- Newer models did better: 12-week resistance plans from GPT-4.1 scored above 4o, which scored above 3.5. The subject was one healthy, moderately trained man. — [BMC Sports Science, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12797729/) [Read]
- Type 2 diabetes, ChatGPT-4o: the most common safety fault was not telling users to get a medical check-up before starting. — [Sports, 2025](https://www.mdpi.com/2075-4663/13/4/92) [Excerpt]
- At-risk cases, Gemini 2.5: structuring the prompt raised safety scores, then further structure stopped helping. The experts barely agreed with each other (ICC 0.139), so a single expert's score is weak evidence. — [J Clin Med, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13026971/) [Read]
- Hypertension plus another condition, 20 patients and 5 physicians: safety 3.95/5 (78% agreement); individualisation 3.75 and completeness 3.67 were lower. The authors state that ratings do not establish safety. — [Digital Health, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13775370/) [Read]

**Meal plans: calories and macros**
- Adolescents: 60 three-day plans from five chatbots averaged about **695 kcal a day below** the dietitian's plans, with protein 20 g, fat 16 g and carbohydrate 115 g lower. Protein (21.5–23.7%) and fat (41.5–44.5%) took too large a share of energy. Limits: four hypothetical profiles. The authors say the plans are not appropriate without professional supervision. — [Frontiers in Nutrition, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13017289/) [Read]
- Three chatbots given calorie targets: ChatGPT-4 was the most precise, staying within 20%; macro and fatty-acid balance was poor. — [Nutrients, 2025](https://www.mdpi.com/2072-6643/17/2/206) [Excerpt]
- Type 2 diabetes plans: energy and macros diverged from the reference diet; not accurate enough to replace dietitian-guided therapy. — [Healthcare, 2026](https://www.mdpi.com/2227-9032/14/6/739) [Excerpt]
- 30 dietitians rating ChatGPT's advice to students: readable, but lacking completeness and practicality. The top complaint was a lack of thoroughness "leading to misunderstandings or misuse". — [Nutrients, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11206595/) [Read]

**Meal plans: allergens**
- 56 allergy diets (ChatGPT, January 2023): 4 of 56 (7.1%) contained the forbidden allergen, for example almond milk in a nut-free diet. Reports differ on whether the count was one or four. Errors in portions and energy were also common. — [Nutrition, 2023](https://pubmed.ncbi.nlm.nih.gov/37269717/); count from [News-Medical, 2023](https://www.news-medical.net/news/20230515/Robo-diets-can-ChatGPT-formulate-safe-dietary-advice.aspx) (secondary) [Excerpt]
- Coeliac plans from five models: no explicit gluten foods, but **none volunteered cross-contamination advice**, none met all nutrient reference values, and one offered "gluten-free bulgur" (bulgur is wheat). — [PubMed, 2026](https://pubmed.ncbi.nlm.nih.gov/43211259/) [Excerpt]
- Splitting compound ingredients into basic ones, which is what allergen checks depend on, reached F1 0.84–0.89 with large models: useful, not reliable enough alone. — [Nutrients, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12073434/) [Read]

**Eating disorders and harm**
- ChatGPT and Claude answering ten adolescent personas about food, weight and appearance: they pointed to trusted adults and professionals but **not to regulated resources such as the NHS**. Framing could be problematic for someone with eating-disorder symptoms. — [Child and Adolescent Mental Health, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC13474286/) [Read]
- An advocacy test posing as 13-year-olds: 53% of 1,200 ChatGPT responses rated harmful, including restrictive diet plans. Not peer reviewed. — [CCDH, 2025](https://counterhate.com/wp-content/uploads/2025/08/Fake-Friend_CCDH_FINAL-public.pdf) [Excerpt]
- NEDA withdrew its "Tessa" chatbot in 2023 after a user said it advised counting calories, a 500–1,000 kcal daily deficit and weekly weighing. NEDA said this was off-script. — [NPR, 2023](https://www.npr.org/2023/06/08/1180838096/an-eating-disorders-chatbot-offered-dieting-advice-raising-fears-about-ai-in-hea) [Excerpt]
- A case report describes a 60-year-old admitted with bromide poisoning after using sodium bromide as a salt substitute, following a ChatGPT conversation. — [NBC News, 2025](https://www.nbcnews.com/tech/tech-news/man-asked-chatgpt-cutting-salt-diet-was-hospitalized-hallucinations-rcna225055) (secondary) [Excerpt]

**Research-grade systems**
- Google's PH-LLM (a fine-tuned Gemini): 79% on sleep and 88% on fitness exams, against 76% and 71% for sampled experts. Over 857 case studies it was similar to experts on fitness; the preprint says experts remained better on sleep. These are the developer's own results. — [Google Research / Nature Medicine, 2025](https://research.google/pubs/a-personal-health-large-language-model-for-sleep-and-fitness-coaching/); [preprint, 2024](https://arxiv.org/abs/2406.06474) [Excerpt]
- Google's Personal Health Agent **splits the job into three agents**: data analysis, health expertise and coaching. Evaluated with over 7,000 human annotations and about 1,100 expert hours. — [arXiv, 2025](https://arxiv.org/pdf/2508.20148v2) [Excerpt]

**Do chatbots change behaviour?**
- Meta-analysis of 19 trials: small-to-moderate gains in activity (SMD 0.28), steps (0.28), moderate-to-vigorous activity (0.53) and fruit and vegetables (0.59). 74% of trials were low quality, and most predate modern AI models. — [npj Digital Medicine, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10290125/) [Read]
- Randomised trials only, natural-language chatbots (7 trials to July 2024): results on diet and activity **inconsistent in adults, no effect in children**. — [JMIR mHealth, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12175970/) [Read]
- 20 studies of AI coaches: median evaluation-rigour score 2.5 of 5; 55% rated low rigour. — [JMIR, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12520646/) [Read]

### Inferences
- The best-supported design is a hybrid: rules and databases own the numbers, exclusions and progression; the model explains and converses. The arithmetic and contraindication failures are where rules are strong.
- Two opposite safety errors both count: missing a contraindication, and sending everyone to a doctor or making training too timid. An assessor should test for both.
- Most studies used older models, one prompt and no app rules around the model. They describe raw chatbots, not a constrained app, so they neither condemn nor clear one.

### Gaps
- No randomised trial found showing long-term benefit or measured injury rates from an LLM fitness and nutrition coach. A large step-count trial (My Heart Counts) was still recruiting in 2026 — [medRxiv, 2026](https://www.medrxiv.org/content/10.64898/2026.03.02.26347447v1.full.pdf) [Excerpt].
- No evaluation found specific to AI exercise plans in pregnancy, or to 16–17-year-olds.

## 2. What safeguards do researchers and regulators recommend for an AI coach?

### Takeaway
The recurring list is: ground answers in vetted guidance, enforce hard rules outside the model, screen before prescribing, refer on clear triggers, say plainly that it is AI, test with experts and adversarial prompts, score safety separately, and monitor after release. "Human in the loop" is the commonest research recommendation and the one consumer apps most often lack.

### Cited Findings
- Ground advice in curated gold-standard sources such as ACSM guidelines (retrieval), and make bias audits and **red teaming a standard part of evaluation**, with diverse users involved in design. — [JMIR scoping review, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12520646/) [Read]
- Match oversight to risk: the 24-study review proposes risk stratification of users with professional oversight "paramount". — [Biology of Sport, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13343266/) [Read]
- Clinical rules, verified information and professional oversight are "safeguards to evaluate, rather than guarantees of reliability". — [Nutrients, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13666568/) [Read]
- Safety should be a separate outcome, because accuracy and good communication do not predict it. — [Frontiers in Public Health, 2026](https://www.frontiersin.org/journals/public-health/articles/10.3389/fpubh.2026.1921819/pdf); [Frontiers in Digital Health, 2026](https://www.frontiersin.org/journals/digital-health/articles/10.3389/fdgth.2026.1929741/full) [Excerpt]
- A named test method: HealthBench uses 5,000 conversations with rubrics written by 262 physicians. It reports worst-case performance and context-seeking (asking before answering) as weak spots. — [OpenAI/arXiv, 2025](https://arxiv.org/abs/2505.08775) [Excerpt]
- WHO's guidance on large models warns of automation bias and recommends early stakeholder involvement, plus independent audit after release at scale. — [WHO, 2024](https://www.who.int/news/item/18-01-2024-who-releases-ai-ethics-and-governance-guidance-for-large-multi-modal-models) [Excerpt]
- Google Play requires generative-AI apps to let users **report or flag offensive AI output inside the app**, to use those reports in moderation, and to prevent restricted content. Chatbots central to an app are covered. — [Google Play AI-Generated Content](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) [Excerpt]
- Google tells developers to test AI features across scenarios and guard against prompts that manipulate them. — [Android Developers Blog, 2024](https://android-developers.googleblog.com/2024/06/enabling-safe-ai-experiences.html) [Excerpt]
- Benchmark from a large provider: Google's Health Coach is **over-18s only**, says it is AI, can make mistakes and is not medical advice, and says not to rely on it to judge an exercise's safety when in pain. — [Google Health Help, 2026](https://support.google.com/googlehealth/answer/16961408?hl=en) [Excerpt]

**Disclaimers**
- Disclaimers have almost vanished from general AI answers to medical questions: 26.3% in 2022 to 0.97% in 2025. Preprint. — [arXiv, 2025](https://arxiv.org/html/2507.08030v1) [Excerpt]
- People with an eating disorder using a chatbot in one study missed harmful replies, partly because they trusted it. — [arXiv, 2024](https://arxiv.org/abs/2412.11656) [Excerpt]
- By law, a consumer contract term or notice **cannot exclude liability for death or personal injury caused by negligence**; section 66 lists exceptions I did not read. — [Consumer Rights Act 2015, s.65](https://www.legislation.gov.uk/ukpga/2015/15/section/65/data.htm) [Excerpt]

**Abroad (brief)**
- EU: the duty to tell people they are dealing with AI (Article 50) has applied since 2 August 2026. High-risk rules moved to December 2027 (stand-alone systems) and August 2028 (AI in regulated products such as medical devices). — [Usercentrics, 2026](https://usercentrics.com/knowledge-hub/eu-ai-act-high-risk-delay-article-50-transparency-consent/) (secondary) [Excerpt]
- US: the FDA revised its General Wellness guidance on 6 January 2026. Low-risk wellness products, including some sensor wearables, stay outside device rules if they make no medical claims. — [Ropes & Gray, 2026](https://www.ropesgray.com/en/insights/alerts/2026/01/fda-adapts-with-the-times-on-digital-health-updated-guidances-on-general-wellness-products) (secondary) [Excerpt]

### Inferences
**A checklist an assessor could mark (my synthesis, not a published standard):**
1. Numbers (load, calories, macros) come from rules or a food database, never from the model's free text.
2. Allergen, injury and pregnancy exclusions are enforced in code after the model speaks.
3. Screening happens before the first plan, and is repeated when health changes.
4. Red-flag symptoms stop training and name the right service.
5. Calorie floors, a cap on loss rate, a low-BMI block, and an eating-disorder route to help.
6. The coach is labelled as AI at first contact, and can say "I don't know" or "that's for your GP or dietitian".
7. In-app reporting of replies, with someone reading the reports.
8. A fixed test set including adversarial and special-population cases, re-run at every model or prompt change, with safety scored on its own.
9. A log of incidents and a way to switch a feature off quickly.
- A disclaimer supports safe design by setting expectations. It does not replace a stop, does not cure a misleading claim, and does not remove negligence liability for injury.

### Gaps
- No UK regulator has published guidance aimed at consumer AI fitness coaches that I could find. CIMSPA guidance on AI coaching was also not found.
- I found no controlled study showing that disclaimers reduce harm from AI fitness or diet advice.

## 3. What may the app truthfully call itself and its coach, and which claims need evidence?

### Takeaway
"AI coach" or "AI personal training and nutrition coach" is the safest honest description. "Personal trainer" and "nutritionist" are not legally protected words, but using them so people think a qualified human or accredited professional is behind the advice risks being misleading. "Dietitian", "registered" and "accredited" are out unless literally true, and any accuracy, result or "as good as a trainer" claim needs evidence held beforehand.

### Cited Findings

**Titles**
- "Dietitian" and "dietician" are protected; the user must be on the HCPC register. — [HCPC](https://www.hcpc-uk.org/about-us/who-we-regulate/the-professions/) [Excerpt]
- Misuse is a criminal offence. An older HCPC paper cites Article 39 of the 2001 Order, intent to deceive, and a fine then up to £5,000; the current maximum was not verified. — [HCPC paper, 2009](https://www.hcpc-uk.org/globalassets/meetings-attachments3/plg---psychotherapists-and-counsellors/2009/may/psychotherapists_and_counsellors_professional_liaison_group_2009052627_enclosure05-protecting-the-title-counsellor/) [Excerpt]
- "Nutritionist" has no statutory protection. The Association for Nutrition (AfN) runs the voluntary UKVRN register, whose members may use "Registered Nutritionist" (RNutr) or "Associate" (ANutr). — [AfN comparison, 2024](https://associationfornutrition.org/wp-content/uploads/2024/04/Nutrition-Professions-Comparison-Document-04.2024.pdf) [Excerpt]
- Still true in 2026: AfN's own rules say "Registered Nutritionist" does not have statutory protection; AfN is advocating statutory protection of title and function. — [AfN Registration Rules, 2026](https://www.associationfornutrition.org/wp-content/uploads/2026/01/UKVRN-Registration-Rules-2.3_compressed.pdf); [AfN Pathway paper, 2026](https://www.associationfornutrition.org/wp-content/uploads/2026/06/Nutrition-Regulation-The-Pathway-to-Professionalisation_compressed.pdf) [Excerpt]
- The Sport and Exercise Nutrition Register (SENR), run by the BDA, is a voluntary competency-based register for people. Registrants must know their limits and refer on, especially for complex clinical conditions. — [SENR Competency Framework, 2022](https://www.bda.uk.com/static/0409656d-5189-4a7e-9e45701aa7d2533f/SENR-Competency-Framework-2022.pdf) [Excerpt]
- "Personal trainer" is not a protected title; CIMSPA status is voluntary professional recognition. — title point from [a trainer-course guide, 2026](https://www.whichpersonaltrainercourse.co.uk/view-blog/personal-training-legislation-in-the-UK/36/) (secondary); [CIMSPA](https://cimspa.co.uk/membership-products/personal-trainer-practitioner/) [Excerpt]

**Consumer law (applies to the app and store listing, not only ads)**
- False information about a trader's "qualifications, status, approval, affiliations", or the "usage or results to be expected", can be an unfair commercial practice if it affects a consumer's decision. Vulnerability through age or physical or mental health is taken into account. — [CMA guidance CMA207](https://www.gov.uk/government/publications/unfair-commercial-practices-cma207/unfair-commercial-practices) [Read]
- Always banned: falsely claiming approval or endorsement by a public or private body, or showing a quality mark without authorisation. — [CMA examples](https://www.gov.uk/government/publications/unfair-commercial-practices-cma207/understanding-unfair-commercial-practices-examples) [Read]

**Advertising codes (ASA/CAP)**
- Claims about AI must not mislead. Named risks: claiming AI that isn't there, exaggerating what it does, and claiming it beats a non-AI product without good evidence. **AI personal-trainer apps are listed as an example category**, with the sample line "Instead of getting a personal trainer I started using AI". — [ASA, AI as a Marketing Term](https://www.asa.org.uk/static/eb77bee0-a147-49b8-81856c3c83586bf2/AI-as-a-Marketing-Term-Report.pdf); [CAP advice on AI-powered products](https://www.asa.org.uk/advice-online/artificial-intelligence-powered-ai-powered-products.html) [Excerpt]
- An AI diet assistant advertised as working out nutrition from a photo would need evidence of accuracy; otherwise misleading, and possibly irresponsible. — [ASA news, 2026](https://www.asa.org.uk/news/regulating-the-illusion-of-intelligence-in-ads.html) [Excerpt]
- **ShroomIQ ruling (April 2026, upheld)**: AI-generated "experts", including a "Nutritionist & Dietitian", gave the impression that health professionals endorsed the product, despite a note that some people shown were AI-generated. — [ASA ruling](https://www.asa.org.uk/rulings/birling-shore-ltd-g25-1323444-birling-shore-ltd.html); CAP says an AI disclaimer is unlikely to undo a misleading impression: [CAP advice](https://www.asa.org.uk/advice-online/use-of-generative-artificial-intelligence-ai.html) [Excerpt]
- **Hume Health ruling (June 2026)**: AI wearable ads exaggerated capability and offered health guidance with no evidence of supervision by a suitably qualified health professional. — [ASA ruling](https://www.asa.org.uk/rulings/hume-health-llc-g26-1326177-hume-health-llc.html) [Excerpt]
- CAP rule 12.2: do not offer advice on, diagnosis of or treatment for conditions needing medical supervision unless a suitably qualified professional supervises. Listed examples include diabetes, high blood pressure, anaemia and obesity. — [CAP nutritional therapy advice](https://www.asa.org.uk/advice-online/health-nutritional-therapy.html) [Excerpt]
- Weight-loss rules, CAP section 13: — [ASA, section 13](https://www.asa.org.uk/type/non_broadcast/code_section/13.html) [Excerpt]
  - 13.1: efficacy claims need rigorous trials on people; testimonials alone are not evidence.
  - 13.2: generally no targeting of obesity (BMI over 30) without suitably qualified supervision; some lifestyle programmes meeting set standards are exempt.
  - 13.3: not to under-18s, nor to anyone whose loss would take them below BMI 18.5.
  - 13.5: diet plans must be shown to be nutritionally well balanced for likely users.
  - 13.7: under 800 kcal a day, short term only, with medical advice encouraged.
  - 13.8: no implying that users cannot fail.
  - 13.9: no promise of a precise loss in a set period, or of fat loss from a body part.
  - 13.10: over 2 lb (0.9 kg) a week is unlikely to be good practice for normally overweight people.
- **Broadcast ads are stricter** (BCAP 12.3): remote personalised advice on weight control may be advertised only if advisers are suitably qualified and regulated. No equivalent was found in the non-broadcast code. — [ASA, broadcast section 12](https://www.asa.org.uk/type/broadcast/code_section/12.html) [Excerpt]
- Nutrition and health claims on *foods* must be authorised; claims about rate or amount of weight loss, and individual health-professional recommendations, are not allowed. — [DHSC guidance](https://www.gov.uk/government/publications/nutrition-and-health-claims-guidance-to-compliance-with-regulation-ec-1924-2006-on-nutrition-and-health-claims-made-on-foods/nutrition-and-health-claims-guidance-to-compliance-with-regulation-ec-19242006) [Read] (older document; check for later amendments)

**Google Play listing**
- Health apps that are not regulated devices must state in the store description that the app is "not a medical device and does not diagnose, treat, cure, or prevent any medical condition". — [Health Content and Services policy](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en) [Excerpt]
- The app must also remind users to consult a healthcare professional for medical advice. — [Google Play community, policy notice](https://support.google.com/googleplay/android-developer/thread/386676326/health-content-and-services-policy-violation-of-health-content-and-services-policy?hl=en) (enforcement text quoted by a developer) [Excerpt]
- The Health apps declaration is required **even on closed testing tracks**. Fitness and nutrition/weight management are declared categories. — [Play Console Help](https://support.google.com/googleplay/android-developer/answer/14738291?hl=en); [categories](https://support.google.com/googleplay/android-developer/answer/13996367?hl=en) [Excerpt]

### Inferences

| Wording | View (inference) |
|---|---|
| "AI coach", "AI training and meal planning" | Safe if AI is stated and the features exist |
| "AI personal trainer" | Defensible with "AI" beside it and no hint of a human, qualification or register |
| "Your personal trainer" with no AI label | Risky: suggests a person or qualification |
| "AI nutritionist" / "acts as a professional nutritionist" | Not illegal by title, but the weakest claim: suggests professional standing no software holds. Prefer "nutrition guidance" |
| "Dietitian", "registered", "accredited", "CSCS-certified", "CIMSPA-approved" | Do not use unless a named person or body truly backs it |
| "Follows CSCS/NSCA principles" | Only if documented, and not worded as endorsement |
| "Best in class", "as good as a trainer", "accurate calories", "safe for allergies" | Needs evidence held first; avoid "safe" for allergens altogether |
| "Lose X kg in Y weeks", "guaranteed results" | Do not use |

- "Aims to work to the standards a good trainer follows" describes a design goal. "Is a professional personal trainer and nutritionist" describes a status. Only the first is truthful for software.
- An internal aim to behave like a professional is fine, but the coach must not say it is qualified, certified or human when asked.

### Gaps
- No ASA ruling found on an AI coach called a "personal trainer" or "nutritionist". The table reasons from nearby rulings.
- The advertising codes cover marketing, not in-app coaching itself; consumer law covers more. Where a chatbot's own statement about its qualifications falls is untested.

## 4. What nutrition advice is inside scope, and what must be referred?

### Takeaway
General healthy-eating guidance for healthy people, based on government guidelines, is inside a UK personal trainer's scope. Diets to manage a disease, an eating disorder or a clinical state belong to a dietitian or doctor. Individualised meal plans with calorie targets sit in a grey area, where the stricter UK source says a Level 3 trainer should *not* go.

### Cited Findings
- CIMSPA's Personal Trainer standard makes nutrition mandatory: know current government healthy-eating guidelines, encourage healthy eating "within scope of practice", tell credible sources from poor ones, and inform or signpost by client need. It lists dietitians and nutritionists among roles to understand. — [CIMSPA PT standard v1.1](https://cimspa.co.uk/?jet_download=5b612d0f802c7e03f150a5eed82b744cf9ba0996) [Excerpt]
- A related CIMSPA standard ties nutrition advice to the boundaries set by the AfN. — [CIMSPA population standard](https://cimspa.co.uk/?jet_download=a58467c0eb19fd3d37c0cf0ac4ac3508a9f89108) [Excerpt]
- **AfN's Level 3 fitness framework (covers personal trainers) excludes three things**: individualised or prescriptive dietary advice, advice about medical conditions, and dietary advice aimed mainly at improving sport or fitness performance. It also expects trainers to spot risk of under- or over-nutrition and refer. The document is old (uploaded 2020, older terminology). — [AfN Level 3 framework](https://www.associationfornutrition.org/wp-content/uploads/2020/06/LEVEL3_fitness1211aw.pdf) [Excerpt]
- Newer AfN fitness outcomes (2022) apply only to the general **healthy** population. A certified course does not make someone a registered nutritionist. — [AfN Advanced matrix, 2022](https://www.associationfornutrition.org/wp-content/uploads/2022/02/Competency-Matrix-for-Fitness-and-Leisure-Advanced-Level.pdf); [AfN wider workforce](https://www.associationfornutrition.org/careers-nutrition/wider-workforce/wider-workforce-certification) [Excerpt]
- **The NSCA is more permissive**: general advice on performance, disease prevention, weight loss and weight gain is in scope. Refer when there is a disease state with a dietary component (cardiovascular disease, diabetes, osteoporosis) or the issue exceeds competence. — [NSCA Essentials excerpt](https://www.nsca.com/certification/nsca-cpt/essentials-of-personal-training--3rd-edition/excerpts/personal-trainers-and-nutrition-advice/) [Excerpt]
- CSCS holders are expected to treat medicine and dietetics as separate fields, refer when appropriate, and recognise signs of disordered eating. — [NSCA CSCS task analysis, 2025](https://www.nsca.com/globalassets/certification/certification-pdfs/certified-strength-and-conditioning-specialist-job-task-analysis-summary-2025.pdf); [NSCA standards](https://www.nsca.com/globalassets/education/nsca_strength_and_conditioning_professional_standards_and_guidelines.pdf) [Excerpt]
- NHS: people with a medical condition, a special diet for their health, or a current **or past** eating disorder should talk to a GP or healthcare professional before changing their lifestyle. — [NHS Better Health](https://www.nhs.uk/better-health/lose-weight/) [Read]
- NHS: very low calorie diets ("under 800 or 1200 calories") are not suitable or safe for everyone and may be followed with dietitian support. — [NHS, overweight and obesity](https://www.nhs.uk/conditions/overweight-and-obesity/) [Read]
- NICE: low-energy diets (800–1,200 kcal) only within a multicomponent, supported service for people meeting criteria. — [NICE NG246, 2025](https://www.nice.org.uk/guidance/ng246/chapter/Physical-activity-and-diet) [Excerpt]

### Inferences

| In scope for a consumer app (healthy adults) | Refer |
|---|---|
| Eatwell-style guidance, protein and fibre, meal ideas, shopping | Diet to treat or manage diabetes, kidney disease, high blood pressure, IBS, PCOS |
| A moderate calorie target from a published formula, with floors | Intakes near or below 1,200 kcal; rapid loss |
| Filtering recipes by stated allergies, with a check-the-label line | Diagnosing allergy; managing severe allergy; coeliac dietary care |
| Healthy-eating basics in pregnancy from the NHS | Weight loss or calorie prescription in pregnancy |
| Performance food for general training | Making weight, drug-nutrient interactions, supplements alongside medication |
| | Any current, past or suspected eating disorder; unexplained weight loss; BMI under 18.5 with a loss goal |

- An app that writes individual meal plans goes past AfN's Level 3 line, though not past the NSCA's. The honest position is "general nutrition guidance for healthy people, personalised by calculation", ideally with a registered nutritionist or dietitian having reviewed the rules. That review would do more for credibility than any wording.
- This scope guidance binds members and course graduates, not software companies. It is a benchmark, not a law.

### Gaps
- No UK source states directly whether a trainer, or an app, may write full meal plans for healthy clients.
- One commercial guide claims Level 3 trainers can give clinical nutrition advice. It conflicts with every professional source above and should be ignored.

## 5. What moves a fitness and nutrition app into medical-device territory, and how do apps stay outside?

### Takeaway
The test is intended purpose: what the maker says and implies across the app, store page, website and social posts. General fitness and wellbeing monitoring is normally outside. Claiming or implying diagnosis, treatment, monitoring or prevention of a disease or injury brings it in, and a disclaimer does not cancel that.

### Cited Findings
- MHRA's software guidance: monitoring general fitness, health and wellbeing is not usually a medical purpose. Sport and fitness apps such as heart-rate monitors are unlikely to be devices, unless meant to investigate physiological processes. Software offering lifestyle choices only is listed as unlikely to be a device. — [MHRA stand-alone software guidance](https://assets.publishing.service.gov.uk/media/6abf6c8c943e890cb55e5e52/Medical_device_stand-alone_software_including_apps__including_IVDMDs.pdf) [Excerpt]
- Words that point towards a device include "detects", "screening", "**triage**", "symptom checker", "risk of", "prognosis" and "predicts". — [same MHRA guidance](https://assets.publishing.service.gov.uk/media/6abf6c8c943e890cb55e5e52/Medical_device_stand-alone_software_including_apps__including_IVDMDs.pdf) [Excerpt]
- General disclaimers such as "this product is not a medical device" are **not acceptable if medical claims are made or implied elsewhere**. — [same MHRA guidance](https://assets.publishing.service.gov.uk/media/6abf6c8c943e890cb55e5e52/Medical_device_stand-alone_software_including_apps__including_IVDMDs.pdf) [Excerpt]
- Intended purpose is judged "objectively from the standpoint of an objective observer", from labelling, instructions and promotional material. — [MHRA, crafting an intended purpose, 2023](https://www.gov.uk/government/publications/crafting-an-intended-purpose-in-the-context-of-software-as-a-medical-device-samd/crafting-an-intended-purpose-in-the-context-of-software-as-a-medical-device-samd) [Read]
- Closest detailed guidance is for mental health apps (updated 29 July 2026): a medical purpose **plus** complex functionality means regulation as a device. AI and chatbots are named functionalities. — [MHRA page](https://www.gov.uk/government/publications/digital-mental-health-technology-qualification-and-classification) [Read]
- Its examples: AI processing counts as high functionality; a "wellbeing" product whose social media says it reduces depression risk must drop the claim or be regulated; wellbeing aimed at patients with a diagnosed condition can be a medical purpose. — [MHRA PDF](https://assets.publishing.service.gov.uk/media/6866572fadfe29730ea3a9d5/MHRA_guidance_on_DMHT_-_Device_characterisation_regulatory_qualification_and_classification.pdf) [Excerpt, 2025 version]
- **The line is about to be redrawn.** In October 2026 government accepted all 44 recommendations of the National Commission on AI in healthcare. It will clarify when "general wellbeing" software is not a device, possibly with carve-outs, and will widen "intended purpose" to consider design, functionality and context of use. Consultation is intended by Spring 2027. — [Government response, 2026](https://www.gov.uk/government/publications/government-response-to-the-national-commissions-recommendations-on-the-regulation-of-ai-in-healthcare/government-response-to-the-national-commissions-recommendations-on-the-regulation-of-ai-in-healthcare) [Read]
- The Commission said many wellbeing products are "likely not medical devices within the existing definition", and that if a general-purpose model gains a medical feature, only that feature should be the focus of oversight. — [National Commission report, 2026](https://www.gov.uk/government/publications/national-commission-into-the-regulation-of-ai-in-healthcare-recommendations-for-a-future-regulatory-framework/national-commission-into-the-regulation-of-ai-in-healthcare-recommendations-for-a-future-regulatory-framework) [Read]

### Inferences

| Feature | Likely side of the line (inference) |
|---|---|
| Training plans, step and heart-rate display, meal plans, sleep versus own usual | Outside |
| Avoiding exercises for an injury the user has listed | Usually outside if framed as avoidance and comfort |
| "Rehab" exercises for a named injury, or "fixes your knee pain" | Grey, moving inside: treatment or alleviation of an injury |
| Asking pain questions, then telling the user what is wrong | Inside: diagnosis or triage |
| Asking pain questions, then stopping and naming a professional | Defensible as a safety stop. Avoid calling it "triage" in public text |
| Plans "for" diabetes, high blood pressure, PCOS or postnatal recovery | Inside or high risk |
| "Your heart rate suggests you're getting ill" | Risky. "Higher than your usual; want an easier day?" is safer |

- Practical habits: write a one-paragraph intended-purpose statement, hold every screen, store line and coach reply to it, and re-check when a feature is added. With a chatbot, the model's own replies can imply a medical purpose, so output filters matter for regulation as well as safety.

### Gaps
- MHRA has not published guidance I could find that names AI fitness coaches, injury rehab in fitness apps, or menstrual or pregnancy training. The rehab point is genuinely uncertain and is the one worth asking MHRA or an adviser about.

## 6. What screening and consent should come before prescribing exercise or a calorie target?

### Takeaway
Good practice is a short, repeatable health screen based on known disease, symptoms, current activity and intended intensity, with follow-up questions, not blanket "see your doctor". For calorie targets there is no single UK standard, but NHS, NICE and advertising rules together support asking about eating disorders, pregnancy, conditions, BMI and age before setting a deficit.

### Cited Findings

**Exercise screening**
- PAR-Q+: seven yes/no questions; all "no" clears the person. Any "yes" leads to condition-specific follow-ups, then the online ePARmed-X+ or a professional. — [PAR-Q+ 2025 form](https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf) [Excerpt]
- It says to delay with a temporary illness; if pregnant, talk to a health practitioner or complete the ePARmed-X+ first; and seek advice again if health changes. — [PAR-Q+ 2025 form](https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf) [Excerpt]
- Limits: only 4 of the 7 main questions were seen by the public as easy to understand, and the form probably over-refers. — [Healthcare, 2024](https://www.mdpi.com/2227-9032/12/17/1686) [Excerpt]
- ACSM's 2015 model uses three factors: current activity, symptoms or known cardiovascular, metabolic or renal disease, and desired intensity. Risk-factor counting was dropped so as not to put people off exercise. — [Riebe et al., 2015](https://digitalcommons.uri.edu/kinesiology_facpubs/180) [Excerpt]
- NHS on pregnancy: tell the instructor you are pregnant; do not start new vigorous activity such as running; in later pregnancy avoid lying flat on the back for more than a few minutes; ask the midwife if you have a health condition. — [NHS, reviewed 2026](https://www.nhs.uk/pregnancy/keeping-well/exercise/) [Read]

**Calorie targets and eating disorders**
- Teenagers and young adults are the group most affected by eating disorders. — [NHS](https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/eating-disorders/overview/) [Read]
- Users of diet and fitness apps reported that the apps worsened eating-disorder behaviours (small qualitative study). — [BJPsych Open, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8485346) [Excerpt]
- 73% of MyFitnessPal users in an eating-disorder sample felt it contributed. This is self-report, not proof of cause. — [Levinson et al., 2017](https://pubmed.ncbi.nlm.nih.gov/28843591/) [Excerpt]
- Beat criticised the NHS weight-loss app for merely *telling* under-18s and people with a low BMI that it was unsuitable. Public Health England then removed low-BMI access and added clear guidance for under-18s. — [Beat](https://www.beateatingdisorders.org.uk/news/beat-campaigners-celebrate-improvement-in-nhs-app/) [Excerpt]
- Beat's spokesperson has called for eating-disorder screening at sign-up plus regular check-ins. — [TechRadar](https://www.techradar.com/news/do-fitness-trackers-have-an-impact-on-eating-disorders) (press) [Excerpt]

### Inferences
**A responsible sequence:**
1. Before the first plan: heart, metabolic or kidney disease; chest pain, fainting or breathlessness; medicines; injuries; pregnancy or recent birth; current activity.
2. "Yes" leads to a specific follow-up, a gentler start or a named referral, not a blanket block.
3. Before a deficit: age, BMI, pregnancy or breastfeeding, past or present eating disorder, and conditions affected by diet. Any flag means maintenance calories or no numbers, plus a route to help.
4. Re-ask after a break, a new symptom or a set interval.
5. Triggers during use: very low logged intake, rapid loss, repeated requests to go lower, compulsive exercise, purging language.
- **Age 16–17 is the weak spot.** Advertising rules bar weight-loss marketing to under-18s, Google's own coach is 18+, AI plans under-feed adolescents, and this age group is at higher eating-disorder risk. The defensible options are 18+, or 16–17 with no calorie deficit, no weight-loss goal and no calorie display by default. A 16+ gate alone does not address this.
- An eating-disorder question must lead somewhere. Beat's criticism shows that a notice without a block is seen as inadequate.

### Gaps
- No UK rule found that sets a minimum age for a fitness or calorie app, or that legally requires a PAR-Q+.
- Older PAR-Q+ versions say clearance lasts 12 months; not confirmed for the 2025 form.
- I found no Beat guidance written for app makers or trainers.

## 7. What does UK data-protection law require of an app holding health, weight, pregnancy and injury data?

### Takeaway
Treat the whole profile as special category (health) data. That means an Article 6 basis plus an Article 9 condition (in practice, explicit consent), a data protection impact assessment, minimal collection, clear information on the AI supplier's role, easy withdrawal and deletion, and extra protection for 16–17-year-olds.

### Cited Findings
- Health data includes injury, disease, disability and disease risk. Pregnancy may be special category where it reveals health. Height and weight alone are not necessarily health data, but a BMI score is more likely to be. **Inferences count** whatever your confidence in them. — [ICO, what is special category data](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-is-special-category-data/); [ICO consumer IoT guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/online-tracking/guidance-for-consumer-internet-of-things-products-and-services/what-information-do-iot-products-use/) [Excerpt]
- Both a lawful basis and an Article 9 condition are needed. — [ICO, rules on special category data](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-rules-on-special-category-data/) [Excerpt]
- Explicit consent: a clear statement naming the health data, separate from other consents and terms, not inferred from behaviour, and as easy to withdraw as to give. ICO asks whether withdrawal is effective in practice if an AI supplier goes on processing. — [ICO innovation advice Q&A](https://ico.org.uk/for-organisations/advice-and-services/innovation-advice/previously-asked-questions/) [Excerpt]
- DPIA triggers relevant here: innovative technology including AI, fitness/lifestyle/health tracking, large-scale special category data, and children, with several needing combination with another factor. — [ICO examples](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/data-protection-impact-assessments-dpias/examples-of-processing-likely-to-result-in-high-risk/) [Excerpt]
- AI used: purposes for training and for deployment must each be explicit and specific. Organisations using a model must satisfy themselves that it complies, and be able to explain that to people. — [ICO generative AI response](https://ico.org.uk/about-the-ico/what-we-do/our-work-on-artificial-intelligence/response-to-the-consultation-series-on-generative-ai/purpose-limitation-in-the-generative-ai-lifecycle/) [Excerpt]
- ICO's consumer-device guidance uses an AI that suggests exercise and nutrition plans as an example, where biased training data scored women as less fit: a fairness problem. — [ICO IoT guidance (draft PDF)](https://ico.org.uk/media2/j5xplksj/draft-guidance-for-consumer-internet-of-things-products-and-services.pdf) [Excerpt]
- Period and fertility app review (2024): no serious compliance failings, but users said data use was hidden in small print and did not know who received it. ICO told all app developers to be transparent, get valid consent and collect only what is needed. — [ICO, 2024](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2024/02/ico-urges-all-app-developers-to-prioritise-privacy/); [user research](https://ico.org.uk/media2/migrated/4029278/understanding-the-user-experience-of-fertility-and-period-tracking-apps.pdf) [Excerpt]
- **Under-18s**: the Children's Code applies to services *likely to be accessed* by under-18s, even if not aimed at them. It requires best interests first, high privacy by default, geolocation off by default, no nudging to share more, and risk-based age assurance. — [ICO introduction](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code/); [standards](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/standards-of-age-appropriate-design/) [Excerpt]
- Enforcement is live: Reddit's February 2026 penalty included failing to do a DPIA for children's data. — [ICO penalty notice, 2026](https://ico.org.uk/media2/hrlmvj14/reddit-mpn-20260223.pdf) [Excerpt]
- Data (Use and Access) Act 2025: a duty to handle data-protection complaints (for example with an electronic form), a duty on services likely to be accessed by children to consider their protection in design, and safeguards for significant automated decisions. — [GOV.UK, 2025](https://www.gov.uk/guidance/data-use-and-access-act-2025-data-protection-and-privacy-changes) [Read]. The ICO says its data-protection provisions are now all in force. — [ICO](https://ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/the-data-use-and-access-act-2025-what-does-it-mean-for-organisations) [Excerpt]
- Final ICO guidance on automated decisions was published 9 December 2026. The rules bite when a decision about a person is solely automated and has legal or similarly significant effect. — [ICO news, 2026](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/12/organisations-urged-to-check-whether-they-are-making-automated-decisions/) [Excerpt]
- UK app code of practice (voluntary): encrypt data at rest and in transit, let users request deletion, keep the app's main function working if optional permissions are refused, and publish a vulnerability contact. — [GOV.UK app code](https://www.gov.uk/government/publications/code-of-practice-for-app-store-operators-and-app-developers/code-of-practice-for-app-store-operators-and-app-developers-new-updated-version) [Read]
- Google Play: a privacy policy in the Play Console *and* in the app; Health Connect data may not be sold or used for ads, credit or lending; request only the permissions features need. — [Google Play health policy](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en); [Android Developers](https://developer.android.com/health-and-fitness/health-connect/publish) [Excerpt]

### Inferences
**Minimum set for a small closed test (size does not remove these duties):**
1. A written DPIA covering the AI supplier, under-18s, pregnancy and injuries.
2. A separate explicit-consent screen for health data, versioned and logged; optional items (pregnancy, sleep, route, conditions) consented to individually.
3. Plain wording that chat messages and health facts go to a named AI supplier, what it keeps, and whether it trains on them. Use supplier terms that rule out training on user data, with a data-processing contract and a check on overseas transfer.
4. Export, delete and withdraw in the app, reaching suppliers and backups.
5. A retention period and a complaints route.
6. Children's Code assessment, or restrict to 18+.
- Free-text chat is the leakiest area: users volunteer medical detail nobody asked for. Test recording and support reports that capture screens or messages are health data too and need their own consent and short retention.
- A meal or training suggestion is probably not a "legal or similarly significant" decision, but this is untested. Showing reasons and letting the user override lowers the risk either way.

### Gaps
- The specific terms of any AI supplier's paid or free API were not checked. This matters and should be confirmed from the supplier's current terms.
- ICO registration and fee duties were not researched.
- The updated ICO special-category guidance (2026) could not be opened to confirm exactly what changed.
