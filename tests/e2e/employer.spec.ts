import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const password = "Medfolio test password for employers";

async function verifyEmail(page:Page,email:string) {
  const folder = process.env.MEDFOLIO_MAIL_OUTBOX!;
  let url = "";
  await expect.poll(async ()=>{
    for (const file of await readdir(folder)) {
      const message = JSON.parse(await readFile(join(folder,file),"utf8"));
      if (message.to===email) url = message.url;
    }
    return Boolean(url);
  }).toBe(true);
  await page.goto(url);
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button",{name:"Verify and set password"}).click();
  await expect(page.getByText(/Email verified/)).toBeVisible();
}

async function employerSignIn(page:Page,email:string) {
  await page.goto("/employer");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page).toHaveURL(/\/employer\/dashboard$/);
}

test("employer verification, plan credits, candidate visibility and recruiter suspension",async({page})=>{
  await page.setViewportSize({width:375,height:850});
  await page.goto("/");
  await page.getByRole("link",{name:"Employer Login"}).click();
  await page.getByRole("link",{name:"Register as an employer"}).click();
  await page.getByLabel("Organization name").fill("Sample Hiring Hospital");
  await page.getByLabel("Contact person").fill("Sample Hiring Lead");
  await page.getByLabel("Work email").fill("lead@example.test");
  await page.getByLabel("Phone number").fill("9000000021");
  await page.getByLabel("Location").fill("Hyderabad");
  await page.getByRole("button",{name:"Send verification email"}).click();
  await expect(page.getByText(/Check your work email/)).toBeVisible();
  await verifyEmail(page,"lead@example.test");
  await employerSignIn(page,"lead@example.test");
  await expect(page.getByText(/review your organization/)).toBeVisible();
  await page.goto("/admin/employers");
  await expect(page).toHaveURL(/\/login$/);

  const admin = await page.context().newPage();
  await admin.goto("/login");
  await admin.getByLabel("Email address").fill("qa@example.test");
  await admin.getByLabel("Password").fill(process.env.MEDFOLIO_BROWSER_PASSWORD!);
  await admin.getByRole("button",{name:"Sign in",exact:true}).click();
  await admin.getByRole("link",{name:"Employers",exact:true}).click();
  await admin.getByRole("link",{name:"Sample Hiring Hospital"}).click();
  await admin.getByRole("button",{name:"Approve organization"}).click();
  await expect(admin.getByRole("button",{name:"Suspend organization"})).toBeVisible();
  await admin.getByLabel("Plan name").fill("Pilot plan");
  await admin.getByLabel("Expiry date (IST)").fill((new Date(Date.now()+7*86400000)).toISOString().slice(0,10));
  await admin.getByLabel("Organization search credits").fill("5");
  await admin.getByLabel("Profile unlock credits").fill("1");
  await admin.getByRole("button",{name:"Assign plan"}).click();
  const searchCredits = admin.getByRole("row").filter({has:admin.getByRole("rowheader",{name:"Search credits",exact:true})});
  await expect(searchCredits.getByRole("cell")).toHaveText(["5","0","5"]);
  await admin.getByLabel("Search credits to add").fill("3");
  await admin.getByLabel("Reason for top-up").fill("Approved pilot top-up");
  await admin.getByRole("button",{name:"Add credits",exact:true}).click();
  await expect(searchCredits.getByRole("cell")).toHaveText(["8","0","8"]);
  await expect(admin.getByText(/Added 3 searches and 0 unlocks. Approved pilot top-up/)).toBeVisible();
  await admin.getByLabel("Recruiter name", {exact:true}).fill("Sample Recruiter");
  await admin.getByLabel("Recruiter work email").fill("recruiter@example.test");
  await admin.getByRole("button",{name:"Invite recruiter"}).click();
  const recruiter = admin.getByRole("article").filter({hasText:"recruiter@example.test"});
  await recruiter.getByLabel("Individual search limit").fill("1");
  await recruiter.getByRole("button",{name:"Save recruiter access"}).click();
  await expect(recruiter.getByLabel("Individual search limit")).toHaveValue("1");

  await page.goto("/enroll");
  await page.getByLabel("Full name").fill("Sample Employer Candidate");
  await page.getByLabel("Email address").fill("candidate@example.test");
  await page.getByLabel("Mobile number").fill("9000000022");
  await page.getByLabel("Career stage").selectOption("student");
  await page.getByLabel("Qualification").selectOption("MBBS");
  await page.getByLabel("Medical college or institution").fill("Sample Medical College");
  await page.getByLabel("Graduation year").fill(String(new Date().getUTCFullYear()));
  await page.getByLabel("Preferred district").selectOption("Hyderabad");
  const available = new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  await page.getByLabel("Available from (optional)").fill(available);
  await page.getByRole("checkbox",{name:/approved employers may see/}).check();
  await page.getByRole("checkbox",{name:/Medfolio may review/}).check();
  await page.getByRole("button",{name:"Submit career profile"}).click();
  await expect(page.getByRole("heading",{name:"Thank you for enrolling"})).toBeVisible();
  const employerAdminURL = admin.url();
  await admin.getByRole("link",{name:"Self-enrollments"}).click();
  await admin.getByRole("article").filter({hasText:"Sample Employer Candidate"})
    .getByRole("button",{name:"Approve and move to Student directory"}).click();
  await admin.getByRole("link",{name:"Student directory"}).click();
  const student = admin.getByRole("article").filter({hasText:"Sample Employer Candidate"});
  await expect(student.getByText("Given at self-enrollment")).toBeVisible();
  await student.getByRole("checkbox",{name:/I confirmed/}).check();
  await student.getByRole("button",{name:"Make visible to employers"}).click();
  await expect(student.getByRole("button",{name:"Hide from employers"})).toBeVisible();

  await verifyEmail(page,"recruiter@example.test");
  await employerSignIn(page,"recruiter@example.test");
  await page.getByRole("link",{name:"Students & Graduates"}).click();
  await page.getByLabel("Career stage").selectOption("student");
  await page.getByLabel("Available by").fill(available);
  await page.getByRole("button",{name:"Search (1 credit)",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Search results · 1 profile"})).toBeVisible();
  await expect(page.getByText("candidate@example.test")).toHaveCount(0);
  await expect(page.getByText(/Available from/)).toBeVisible();
  await page.getByRole("link",{name:"Earliest availability"}).click();
  await expect(page).toHaveURL(/sort=availability/);
  await page.reload();
  await expect(page.getByText(/Organization searches remaining 7/)).toBeVisible();
  await page.getByRole("button",{name:"Search (1 credit)",exact:true}).click();
  await expect(page.getByText("You have reached your individual search limit.",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Save to shortlist"}).click();
  await page.getByRole("link",{name:"Shortlist",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Shortlist · 1 profile"})).toBeVisible();
  await page.getByText("Unlock profile",{exact:true}).click();
  await expect(page.getByText(/Profile unlocks remaining 1/)).toBeVisible();
  await page.getByRole("button",{name:"Confirm unlock (1 credit)"}).click();
  await expect(page.getByText("candidate@example.test")).toBeVisible();
  const unlockedUrl = page.url();
  await page.getByRole("link",{name:"Open shortlist"}).click();
  await expect(page.getByText(/Profile unlocks remaining 0/)).toBeVisible();
  await page.getByRole("link",{name:"Open profile"}).click();
  await expect(page.getByText("candidate@example.test")).toBeVisible();

  await admin.goto(employerAdminURL);
  await recruiter.getByLabel("Recruiter access enabled").uncheck();
  await recruiter.getByRole("button",{name:"Save recruiter access"}).click();
  await expect(recruiter.getByText(/Suspended/)).toBeVisible();
  await page.goto(unlockedUrl);
  await expect(page).toHaveURL(/\/employer$/);
  await admin.close();
});
