# Website text

Every piece of text on the site has a box below. To change it:

1. Double-click `edit.command` in this folder. Your site opens in the browser.
2. Change the words in a box and save this file. The page updates by itself.
3. Commit and push when you like the result.

"See it" opens the page at that text and outlines it. The links work while `edit.command` is running.

- Leave the lines that start with ` ``` ` as they are. They tie each box to its place on the page.
- A new line in a box is a new line on the page.
- In bullet points, start each one with `- `. You can add, remove, or reorder them.
- For a link, write `[the words](#projects/airfare)` or use a full web address. For bold, write `**the words**`.
- Empty a paragraph or a list to hide it.

## Opening screen

**Big heading** ([see it](http://127.0.0.1:8820/?show=top.name))

```top.name
Will Biloski
```

**Line under your name** ([see it](http://127.0.0.1:8820/?show=top.subject))

```top.subject
Information science at Cornell, class of 2028
```

**Introduction** ([see it](http://127.0.0.1:8820/?show=top.intro))

```top.intro
So far I’ve worked through 130 years of Ithaca snowfall, 245,955 airfares, and one zebrafish chromosome. I’m looking for data science internships for summer 2027.
```

**First button** ([see it](http://127.0.0.1:8820/?show=top.button))

```top.button
See projects
```

**Second button** ([see it](http://127.0.0.1:8820/?show=top.resume))

```top.resume
Résumé (PDF)
```

**Scroll hint** ([see it](http://127.0.0.1:8820/?show=top.hint))

```top.hint
Scroll to dive
```

## Bar at the top

**Your name** ([see it](http://127.0.0.1:8820/?show=bar.name))

```bar.name
Will Biloski
```

**Projects tab** ([see it](http://127.0.0.1:8820/?show=bar.projects))

```bar.projects
Projects
```

**Experience tab** ([see it](http://127.0.0.1:8820/?show=bar.experience))

```bar.experience
Experience
```

**Skills tab** ([see it](http://127.0.0.1:8820/?show=bar.skills))

```bar.skills
Skills
```

**About tab** ([see it](http://127.0.0.1:8820/?show=bar.about))

```bar.about
About
```

**Contact tab** ([see it](http://127.0.0.1:8820/?show=bar.contact))

```bar.contact
Contact
```

**Résumé link** ([see it](http://127.0.0.1:8820/?show=bar.resume))

```bar.resume
Résumé
```

## Projects

**Heading** ([see it](http://127.0.0.1:8820/?show=projects.heading))

```projects.heading
Projects
```

**Line under the heading** ([see it](http://127.0.0.1:8820/?show=projects.intro))

```projects.intro
Open a bubble for the findings, a look at the work, and the code.
```

### Is Ithaca losing its winters?

**Title, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=winters.title))

```winters.title
Is Ithaca losing its winters?
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=winters.teaser))

```winters.teaser
The last ten winters averaged 24% less snow than 1951 to 2000.
```

**Opening lines of the details** ([see it](http://127.0.0.1:8820/?show=winters.summary))

```winters.summary
A scrolling data story that tests whether Ithaca is getting less snow, using 130 years of daily NOAA weather records.
```

**Main button** ([see it](http://127.0.0.1:8820/?show=winters.button))

```winters.button
Read the story
```

**Chart title** ([see it](http://127.0.0.1:8820/?show=winters.chart))

```winters.chart
Total snowfall in Ithaca each winter
```

**Chart label, red bars** ([see it](http://127.0.0.1:8820/?show=winters.recent))

```winters.recent
Last ten winters
```

**Chart label, green bars** ([see it](http://127.0.0.1:8820/?show=winters.earlier))

```winters.earlier
Earlier winters
```

**Chart label, dashed line** ([see it](http://127.0.0.1:8820/?show=winters.average))

```winters.average
Average
```

**Note under the chart** ([see it](http://127.0.0.1:8820/?show=winters.note))

```winters.note
Gaps are winters with too many missing days.
```

**Link that opens the table** ([see it](http://127.0.0.1:8820/?show=winters.table))

```winters.table
Show the numbers
```

**First column of the table** ([see it](http://127.0.0.1:8820/?show=winters.year))

```winters.year
Winter ending
```

**Second column of the table** ([see it](http://127.0.0.1:8820/?show=winters.snow))

```winters.snow
Snowfall
```

**First heading** ([see it](http://127.0.0.1:8820/?show=winters.heading))

```winters.heading
What I found
```

**First bullet points** ([see it](http://127.0.0.1:8820/?show=winters.points))

```winters.points
- The last ten winters averaged 52 inches of snow, 24% less than the 1951 to 2000 average.
- Each degree (F) of winter warming comes with about 3 inches less snow.
- Snowfall peaked in the 1960s at a ten-year average of 79 inches. The latest ten-year average is the lowest since 1938.
```

**Second heading** ([see it](http://127.0.0.1:8820/?show=winters.heading-2))

```winters.heading-2
How I made it
```

**Paragraph** ([see it](http://127.0.0.1:8820/?show=winters.text))

```winters.text
I cleaned more than 48,900 rows in R, left out winters with too many missing days, and drew seven ggplot2 charts. The story is published with Quarto and the closeread extension.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=winters.tools))

```winters.tools
R, tidyverse, ggplot2, Quarto
```

### U.S. airfare

**Title, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=airfare.title))

```airfare.title
U.S. airfare, 1993 to 2024
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=airfare.teaser))

```airfare.teaser
After inflation, the average fare fell about 45%.
```

**Opening lines of the details** ([see it](http://127.0.0.1:8820/?show=airfare.summary))

```airfare.summary
A team analysis of 245,955 route fare records. Ticket prices went up, but far less than prices overall.
```

**Main button** ([see it](http://127.0.0.1:8820/?show=airfare.button))

```airfare.button
Read the notebook
```

**Chart title** ([see it](http://127.0.0.1:8820/?show=airfare.chart))

```airfare.chart
Average U.S. airfare by year
```

**Chart label, red line** ([see it](http://127.0.0.1:8820/?show=airfare.real))

```airfare.real
In 2024 dollars
```

**Chart label, dark line** ([see it](http://127.0.0.1:8820/?show=airfare.paid))

```airfare.paid
Price paid
```

**Note under the chart** ([see it](http://127.0.0.1:8820/?show=airfare.note))

```airfare.note
The source has no fares for 1995.
```

**Link that opens the table** ([see it](http://127.0.0.1:8820/?show=airfare.table))

```airfare.table
Show the numbers
```

**First column of the table** ([see it](http://127.0.0.1:8820/?show=airfare.year))

```airfare.year
Year
```

**First heading** ([see it](http://127.0.0.1:8820/?show=airfare.heading))

```airfare.heading
What we found
```

**First bullet points** ([see it](http://127.0.0.1:8820/?show=airfare.points))

```airfare.points
- Adjusted for inflation, the average fare fell about 45% between 1993 and 2024.
- Fares ran about 2% higher in the first half of the year than in the second.
- Distance explains about 30% of the variation in fares.
```

**Second heading** ([see it](http://127.0.0.1:8820/?show=airfare.heading-2))

```airfare.heading-2
What I did
```

**Paragraph** ([see it](http://127.0.0.1:8820/?show=airfare.text))

```airfare.text
I wrote the SQL analysis of fares by quarter, and worked with Anderson Ramirez, Cian Llerena, and Sophia Escalante on the cleaning and the regression models.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=airfare.tools))

```airfare.tools
Python, SQL, DuckDB, pandas, scikit-learn, statsmodels, seaborn
```

### Video game movies

**Title, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=movies.title))

```movies.title
Video game movies
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=movies.teaser))

```movies.teaser
Three companies made 9 of 25 films and about 74% of the box office.
```

**Opening lines of the details** ([see it](http://127.0.0.1:8820/?show=movies.summary))

```movies.summary
An analysis of 240 released and announced video game films: who makes them, what they earn, and who likes them.
```

**Main button** ([see it](http://127.0.0.1:8820/?show=movies.button))

```movies.button
Read the report
```

**Chart title** ([see it](http://127.0.0.1:8820/?show=movies.chart))

```movies.chart
Worldwide box office of video game films
```

**Chart label, filled marks** ([see it](http://127.0.0.1:8820/?show=movies.double))

```movies.double
Made at least double its budget
```

**Chart label, outlined marks** ([see it](http://127.0.0.1:8820/?show=movies.less))

```movies.less
Made less than that
```

**Chart label, dashed line** ([see it](http://127.0.0.1:8820/?show=movies.trend))

```movies.trend
Trend
```

**Note under the chart** ([see it](http://127.0.0.1:8820/?show=movies.note))

```movies.note
In 2024 dollars, for the 57 films with a published budget and box office.
```

**Link that opens the table** ([see it](http://127.0.0.1:8820/?show=movies.table))

```movies.table
Show the numbers
```

**First column of the table** ([see it](http://127.0.0.1:8820/?show=movies.film))

```movies.film
Film
```

**Second column of the table** ([see it](http://127.0.0.1:8820/?show=movies.year))

```movies.year
Year
```

**Third column of the table** ([see it](http://127.0.0.1:8820/?show=movies.earned))

```movies.earned
Box office
```

**Fourth column of the table** ([see it](http://127.0.0.1:8820/?show=movies.budget))

```movies.budget
Budget
```

**First heading** ([see it](http://127.0.0.1:8820/?show=movies.heading))

```movies.heading
What I found
```

**First bullet points** ([see it](http://127.0.0.1:8820/?show=movies.points))

```movies.points
- Nintendo, Sega, and Mojang made 9 of the 25 films from 2019 to 2025 but earned about 74% of the box office.
- On the films critics and audiences disagreed about most, audiences scored them far higher.
```

**Second heading** ([see it](http://127.0.0.1:8820/?show=movies.heading-2))

```movies.heading-2
How I made it
```

**Paragraph** ([see it](http://127.0.0.1:8820/?show=movies.text))

```movies.text
I cleaned the data in R, converted yen to dollars, and adjusted earnings for inflation so older films compare fairly.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=movies.tools))

```movies.tools
R, tidyverse, ggplot2, Quarto
```

### Ski conditions app

**Title, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=ski.title))

```ski.title
Ski conditions app
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=ski.teaser))

```ski.teaser
Trails, lifts, and a live five-day forecast for Greek Peak.
```

**Opening lines of the details** ([see it](http://127.0.0.1:8820/?show=ski.summary))

```ski.summary
A phone app for checking Greek Peak before you drive there: which trails and lifts are open, and what the weather is doing.
```

**First heading** ([see it](http://127.0.0.1:8820/?show=ski.heading))

```ski.heading
What it does
```

**First bullet points** ([see it](http://127.0.0.1:8820/?show=ski.points))

```ski.points
- Lists trail and lift status, with filters for open, groomed, and night trails.
- Pulls current weather and a five-day forecast from Open-Meteo.
- Shows the trails on a satellite map.
```

**Paragraph** ([see it](http://127.0.0.1:8820/?show=ski.text))

```ski.text
I coach skiing at Greek Peak, but this is my own project. It isn’t made or endorsed by the resort.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=ski.tools))

```ski.tools
React Native, Expo, JavaScript
```

### Super Sailing

**Title, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=sailing.title))

```sailing.title
Super Sailing
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=sailing.teaser))

```sailing.teaser
A responsive site about boats, technique, and races.
```

**Opening lines of the details** ([see it](http://127.0.0.1:8820/?show=sailing.summary))

```sailing.summary
A multi-page guide to sailing: how boats are classified, how to handle them, and the races worth watching.
```

**First heading** ([see it](http://127.0.0.1:8820/?show=sailing.heading))

```sailing.heading
What I built
```

**First bullet points** ([see it](http://127.0.0.1:8820/?show=sailing.points))

```sailing.points
- Layouts that adapt to phones and desktops.
- Modal windows and a hamburger menu written with jQuery.
- Pages tuned for speed with Lighthouse audits.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=sailing.tools))

```sailing.tools
HTML, CSS, JavaScript, jQuery
```

## Experience

**Heading** ([see it](http://127.0.0.1:8820/?show=experience.heading))

```experience.heading
Experience
```

**Line under the heading** ([see it](http://127.0.0.1:8820/?show=experience.intro))

```experience.intro
Two research labs, a student tech organization, and a lot of teaching.
```

### Murphy Lab

**Name, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=murphy-lab.title))

```murphy-lab.title
Murphy Lab
```

**Role and dates in the bubble** ([see it](http://127.0.0.1:8820/?show=murphy-lab.role))

```murphy-lab.role
Undergraduate research assistant
June 2026 to present
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=murphy-lab.teaser))

```murphy-lab.teaser
Found 4,229 copies of a gene family where the standard tool had placed 79.
```

**Role, dates, and place in the details** ([see it](http://127.0.0.1:8820/?show=murphy-lab.summary))

```murphy-lab.summary
Undergraduate research assistant, June 2026 to present
Cornell Department of Molecular Biology and Genetics
```

**Bullet points** ([see it](http://127.0.0.1:8820/?show=murphy-lab.points))

```murphy-lab.points
- Compared chromosome 4, about 78 million bases long, between two zebrafish strains using minimap2 alignments and a PGGB pangenome graph.
- Located 4,229 copies of the mir430 microRNA genes with BLAST. Liftoff, the standard annotation transfer tool, had placed only 79.
- Profiled the last 5 million bases with RepeatMasker. They are about 68% repeats in both strains, and neither assembly reaches the telomere.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=murphy-lab.tools))

```murphy-lab.tools
Bash, minimap2, PGGB, BLAST, RepeatMasker
```

### Kappa Theta Pi

**Name, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=kappa-theta-pi.title))

```kappa-theta-pi.title
Kappa Theta Pi
```

**Role and dates in the bubble** ([see it](http://127.0.0.1:8820/?show=kappa-theta-pi.role))

```kappa-theta-pi.role
Vice president of brotherhood
January 2026 to present
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=kappa-theta-pi.teaser))

```kappa-theta-pi.teaser
One of 10 selected from about 150 applicants.
```

**Role, dates, and place in the details** ([see it](http://127.0.0.1:8820/?show=kappa-theta-pi.summary))

```kappa-theta-pi.summary
Vice president of brotherhood, January 2026 to present
Professional technical fraternity at Cornell
```

**Bullet points** ([see it](http://127.0.0.1:8820/?show=kappa-theta-pi.points))

```kappa-theta-pi.points
- Selected for a new member class of 10 from about 150 applicants, then completed a curriculum in data science and full-stack development.
- Manage a budget of more than $5,000 and organize networking, career, and social events.
- Turned market and financial data into business recommendations on tech consulting work.
- Co-organized a fundraiser that raised over $1,000, from order forms to staffing the tables.
```

### Merrill Sailing Center

**Name, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=merrill-sailing.title))

```merrill-sailing.title
Merrill Sailing Center
```

**Role and dates in the bubble** ([see it](http://127.0.0.1:8820/?show=merrill-sailing.role))

```merrill-sailing.role
Class instructor and head camp counselor
March 2024 to present
```

**Role, dates, and place in the details** ([see it](http://127.0.0.1:8820/?show=merrill-sailing.summary))

```merrill-sailing.summary
Class sailing instructor and head camp counselor, March 2024 to present
Ithaca, New York
```

**Bullet points** ([see it](http://127.0.0.1:8820/?show=merrill-sailing.points))

```merrill-sailing.points
- Teach Cornell’s small boat and keelboat sailing PE classes.
- Plan the daily curriculum and on-water activities for children at sailing camp.
```

### Greek Peak Adaptive Snowsports

**Name, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=greek-peak.title))

```greek-peak.title
Greek Peak Adaptive Snowsports
```

**Role and dates in the bubble** ([see it](http://127.0.0.1:8820/?show=greek-peak.role))

```greek-peak.role
Adaptive ski coach
December 2023 to present
```

**Role, dates, and place in the details** ([see it](http://127.0.0.1:8820/?show=greek-peak.summary))

```greek-peak.summary
Adaptive ski coach, December 2023 to present
Cortland, New York
```

**Bullet points** ([see it](http://127.0.0.1:8820/?show=greek-peak.points))

```greek-peak.points
- Teach individualized ski lessons to children, adolescents, and adults with physical and cognitive disabilities.
- Completed SafeSport and adaptive instructor training.
```

### Varner Lab

**Name, in the bubble and the details** ([see it](http://127.0.0.1:8820/?show=varner-lab.title))

```varner-lab.title
Varner Lab
```

**Role and dates in the bubble** ([see it](http://127.0.0.1:8820/?show=varner-lab.role))

```varner-lab.role
High school research assistant
July to September 2023
```

**Line in the bubble** ([see it](http://127.0.0.1:8820/?show=varner-lab.teaser))

```varner-lab.teaser
Modeled cell growth in Julia.
```

**Role, dates, and place in the details** ([see it](http://127.0.0.1:8820/?show=varner-lab.summary))

```varner-lab.summary
High school research assistant, July to September 2023
Cornell Department of Chemical and Biomolecular Engineering
```

**Bullet points** ([see it](http://127.0.0.1:8820/?show=varner-lab.points))

```varner-lab.points
- Measured and modeled how cells respond to different levels of D-gluconate, and what that does to protein and mRNA production over time.
- Modeled cell growth and ran sensitivity analyses in Julia.
- Presented the results to researchers from several labs, showing how higher gluconate levels drove exponential gains in trait expression.
```

**Tools** ([see it](http://127.0.0.1:8820/?show=varner-lab.tools))

```varner-lab.tools
Julia, DifferentialEquations.jl, GlobalSensitivity.jl, DataFrames.jl
```

## Skills

**Heading** ([see it](http://127.0.0.1:8820/?show=skills.heading))

```skills.heading
Skills
```

**Python: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.python))

```skills.python
Python
```

**Python: description** ([see it](http://127.0.0.1:8820/?show=skills.python.text))

```skills.python.text
pandas, NumPy, scikit-learn, Matplotlib, seaborn, Beautiful Soup, statsmodels.
```

**Python: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.python.link))

```skills.python.link
Airfare analysis
```

**R: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.r))

```skills.r
R
```

**R: description** ([see it](http://127.0.0.1:8820/?show=skills.r.text))

```skills.r.text
tidyverse (dplyr, ggplot2, tidyr) and Quarto.
```

**R: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.r.link))

```skills.r.link
Ithaca’s winters
```

**R: second button** ([see it](http://127.0.0.1:8820/?show=skills.r.link-2))

```skills.r.link-2
Video game movies
```

**SQL: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.sql))

```skills.sql
SQL
```

**SQL: description** ([see it](http://127.0.0.1:8820/?show=skills.sql.text))

```skills.sql.text
MySQL, PostgreSQL, DuckDB.
```

**SQL: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.sql.link))

```skills.sql.link
Quarterly fares in the airfare analysis
```

**Julia: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.julia))

```skills.julia
Julia
```

**Julia: description** ([see it](http://127.0.0.1:8820/?show=skills.julia.text))

```skills.julia.text
DifferentialEquations.jl, GlobalSensitivity.jl, DataFrames.jl.
```

**Julia: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.julia.link))

```skills.julia.link
Cell growth models at the Varner Lab
```

**JavaScript: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.javascript))

```skills.javascript
JavaScript
```

**JavaScript: description** ([see it](http://127.0.0.1:8820/?show=skills.javascript.text))

```skills.javascript.text
React Native and jQuery, with HTML and CSS.
```

**JavaScript: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.javascript.link))

```skills.javascript.link
Ski conditions app
```

**JavaScript: second button** ([see it](http://127.0.0.1:8820/?show=skills.javascript.link-2))

```skills.javascript.link-2
Super Sailing
```

**Genomics: button, and the word the fish spell** ([see it](http://127.0.0.1:8820/?show=skills.genomics))

```skills.genomics
Genomics
```

**Genomics: description** ([see it](http://127.0.0.1:8820/?show=skills.genomics.text))

```skills.genomics.text
Bash, minimap2, PGGB, BLAST, RepeatMasker.
```

**Genomics: button to the work** ([see it](http://127.0.0.1:8820/?show=skills.genomics.link))

```skills.genomics.link
Research at the Murphy Lab
```

**Words before the buttons** ([see it](http://127.0.0.1:8820/?show=shared.used))

```shared.used
Used for
```

**Last line** ([see it](http://127.0.0.1:8820/?show=skills.also))

```skills.also
Also Java, LaTeX, Tableau, Power BI, Excel, Git, Jupyter, RStudio, and VS Code.
```

## About

**Heading** ([see it](http://127.0.0.1:8820/?show=about.heading))

```about.heading
About
```

**First paragraph** ([see it](http://127.0.0.1:8820/?show=about.first))

```about.first
I’m from Ithaca, New York, and I’ve been sailing since I was eight, with summers at the Sakonnet Yacht Club in Rhode Island. That’s why this site starts on a boat.
```

**Second paragraph** ([see it](http://127.0.0.1:8820/?show=about.second))

```about.second
At Cornell I major in information science with a concentration in data science and a minor in business. Outside class I teach sailing at the Merrill Sailing Center and coach adaptive skiing at Greek Peak.
```

### Education

**Bubble title** ([see it](http://127.0.0.1:8820/?show=education.bubble))

```education.bubble
Cornell, class of 2028
```

**Bubble link** ([see it](http://127.0.0.1:8820/?show=education.open))

```education.open
See coursework
```

**Title of the details** ([see it](http://127.0.0.1:8820/?show=education.title))

```education.title
Cornell University
```

**Degree and dates** ([see it](http://127.0.0.1:8820/?show=education.summary))

```education.summary
Bachelor of Arts, College of Arts and Sciences
August 2024 to May 2028 (expected)
```

**Major and minor** ([see it](http://127.0.0.1:8820/?show=education.text))

```education.text
Information science major, data science concentration, business minor.
```

**First heading** ([see it](http://127.0.0.1:8820/?show=education.heading))

```education.heading
Data and computing courses
```

**First course list** ([see it](http://127.0.0.1:8820/?show=education.text-2))

```education.text-2
Object-Oriented Programming and Data Structures, Introduction to Data Science, Data Science Consulting, Linear Algebra, Intro Stats for Data Science
```

**Second heading** ([see it](http://127.0.0.1:8820/?show=education.heading-2))

```education.heading-2
Business courses
```

**Second course list** ([see it](http://127.0.0.1:8820/?show=education.text-3))

```education.text-3
Financial Accounting, Finance, Microeconomics, Business Management, Marketing
```

## Contact

**Heading** ([see it](http://127.0.0.1:8820/?show=contact.heading))

```contact.heading
Contact
```

**Message** ([see it](http://127.0.0.1:8820/?show=contact.text))

```contact.text
You’ve reached the bottom. Write to me about data science internships for summer 2027, any of these projects, or sailing.
```

**Email address, which also sets where the link writes to** ([see it](http://127.0.0.1:8820/?show=contact.email))

```contact.email
wb292@cornell.edu
```

**LinkedIn link** ([see it](http://127.0.0.1:8820/?show=contact.linkedin))

```contact.linkedin
LinkedIn
```

**GitHub link** ([see it](http://127.0.0.1:8820/?show=contact.github))

```contact.github
GitHub
```

**Résumé link** ([see it](http://127.0.0.1:8820/?show=contact.resume))

```contact.resume
Résumé (PDF)
```

**Button back to the top** ([see it](http://127.0.0.1:8820/?show=contact.up))

```contact.up
Back to the surface
```

## Buttons used in several places

**Link in every project bubble** ([see it](http://127.0.0.1:8820/?show=shared.open-project))

```shared.open-project
Open project
```

**Link in every job bubble** ([see it](http://127.0.0.1:8820/?show=shared.open-role))

```shared.open-role
See what I did
```

**Code button in every project** ([see it](http://127.0.0.1:8820/?show=shared.code))

```shared.code
View the code
```

**Button that loads a live report** ([see it](http://127.0.0.1:8820/?show=shared.load))

```shared.load
Load the live version here
```

**Button that closes the details** ([see it](http://127.0.0.1:8820/?show=shared.close))

```shared.close
Close
```

**Button that stops the motion** ([see it](http://127.0.0.1:8820/?show=shared.pause))

```shared.pause
Pause motion
```

**Button that starts it again** ([see it](http://127.0.0.1:8820/?show=shared.play))

```shared.play
Play motion
```

## While things load

**Loading message** ([see it](http://127.0.0.1:8820/?show=shared.loading))

```shared.loading
Loading
```

**Shown if a live report is slow** ([see it](http://127.0.0.1:8820/?show=shared.slow))

```shared.slow
This is taking a while.
```

**Link shown with it** ([see it](http://127.0.0.1:8820/?show=shared.new-tab))

```shared.new-tab
Open it in a new tab
```

## Search results and link previews

**Browser tab and search title** ([see it](http://127.0.0.1:8820/?show=site.title))

```site.title
Will Biloski, data science portfolio
```

**Description in search results** ([see it](http://127.0.0.1:8820/?show=site.description))

```site.description
Will Biloski studies information science and data science at Cornell. Projects on Ithaca snowfall, U.S. airfare, and video game movies, plus genomics research.
```

**Description when the link is shared** ([see it](http://127.0.0.1:8820/?show=site.share))

```site.share
Dive in: projects on Ithaca snowfall, U.S. airfare, and video game movies, plus genomics research at Cornell.
```

## Descriptions for screen readers

**Your photo** ([see it](http://127.0.0.1:8820/?show=about.photo))

```about.photo
Will Biloski in a navy suit and purple tie
```

**Snowfall chart** ([see it](http://127.0.0.1:8820/?show=winters.picture))

```winters.picture
Bar chart of total snowfall in Ithaca each winter from 1895 to 2026. The average is 62 inches, and most recent winters fall below it.
```

**Snowfall chart, the version drawn on the page** ([see it](http://127.0.0.1:8820/?show=winters.about))

```winters.about
Bar chart of total snowfall in Ithaca for 105 winters from 1895 to 2026. The average is 62 inches. The highest is 117 inches, in 1994, and the last ten winters average 52 inches. Use the left and right arrow keys to read each winter.
```

**Live snowfall story** ([see it](http://127.0.0.1:8820/?show=winters.live))

```winters.live
Is Ithaca losing its winters? Live story
```

**Airfare chart** ([see it](http://127.0.0.1:8820/?show=airfare.about))

```airfare.about
Line chart. In 2024 dollars the average fare fell from $462 in 1993 to $255 in 2024. The price paid rose from $213 to $255. Use the left and right arrow keys to read each year.
```

**Movie chart** ([see it](http://127.0.0.1:8820/?show=movies.picture))

```movies.picture
Scatter plot of worldwide box office by release year, adjusted for inflation, with a rising trend line. The Super Mario Bros. Movie and A Minecraft Movie are far above the rest.
```

**Movie chart, the version drawn on the page** ([see it](http://127.0.0.1:8820/?show=movies.about))

```movies.about
Scatter plot of 57 video game films by release year and worldwide box office in 2024 dollars, with a rising trend line. The Super Mario Bros. Movie earned about $1,401M and A Minecraft Movie about $933M. Use the left and right arrow keys to read each film.
```

**Live movie report** ([see it](http://127.0.0.1:8820/?show=movies.live))

```movies.live
Video game movies, live report
```

**Ski app, weather screen** ([see it](http://127.0.0.1:8820/?show=ski.picture))

```ski.picture
Weather screen: 30 degrees and partly cloudy, with a five-day forecast showing snow Monday through Wednesday
```

**Ski app, trails screen** ([see it](http://127.0.0.1:8820/?show=ski.picture-2))

```ski.picture-2
Trail status screen listing beginner trails with day, night, and surface columns
```

**Sailing site, home page** ([see it](http://127.0.0.1:8820/?show=sailing.picture))

```sailing.picture
Super Sailing home page with a navy header, a photo of a sailboat, and an introduction
```

**Sailing site, races page** ([see it](http://127.0.0.1:8820/?show=sailing.picture-2))

```sailing.picture-2
Sailing races page from the Super Sailing site
```

**Link that skips the bar** ([see it](http://127.0.0.1:8820/?show=bar.skip))

```bar.skip
Skip to projects
```

**Name of the tab bar** ([see it](http://127.0.0.1:8820/?show=hidden.tabs))

```hidden.tabs
Sections
```

**Name of the skill buttons** ([see it](http://127.0.0.1:8820/?show=hidden.skills))

```hidden.skills
Pick a skill
```
