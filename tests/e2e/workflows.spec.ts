import { expect, test } from "./fixtures";
import Excel from "exceljs";

test("homepage, medical filters, and responsive navigation",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Your next chapter in medicine starts here."})).toBeVisible();
  await expect(page.getByRole("img",{name:"Editorial illustration of an Indian doctor in a hospital corridor"})).toBeVisible();
  const image=page.getByRole("img",{name:"Editorial illustration of an Indian doctor in a hospital corridor"});
  await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  if(process.env.MEDFOLIO_CAPTURE_HOME==="true") { await page.evaluate(()=>document.fonts.ready); await page.screenshot({path:".medfolio/home-desktop.png"}); }
  await page.locator('select[name="specialty"]').selectOption("cardiology");
  await page.locator('select[name="district"]').selectOption("hyderabad");
  await page.getByRole("button",{name:"Search jobs"}).click();
  await expect(page).toHaveURL(/specialty=cardiology&district=hyderabad/);
  await expect(page.getByRole("heading",{name:"No opportunities found"})).toBeVisible();
  await page.setViewportSize({width:375,height:850});
  await page.goto("/");
  await expect(page.getByRole("link",{name:"Explore opportunities"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  if(process.env.MEDFOLIO_CAPTURE_HOME==="true") await page.screenshot({path:".medfolio/home-mobile.png",fullPage:true});
});

test("protected sign-in, workbook template, preview, import and directory filtering",async({page})=>{
  expect((await page.goto("/admin/doctors/export"))?.status()).toBe(403);
  await page.goto("/admin/doctors/import");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email address").fill("qa@example.test");
  await page.getByLabel("Password").fill(process.env.MEDFOLIO_BROWSER_PASSWORD!);
  await page.getByRole("button",{name:"Sign in"}).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.getByRole("link",{name:"Import doctors"}).click();
  const download=page.waitForEvent("download");
  await page.getByRole("link",{name:"Excel template"}).click();
  expect((await download).suggestedFilename()).toBe("medfolio-doctor-template.xlsx");
  const book=new Excel.Workbook();
  book.addWorksheet("December").addRows([
    ["Doctor Name","Contact No","Spec","Council","Reg No","District"],
    ["Dr. Browser Test Alpha","9000000004","Cardiology","Synthetic Council","00001","Hyderabad"],
    ["Dr. Browser Test Beta","9000000005","Cardiology","Synthetic Council","00001","Hyderabad"],
  ]);
  await page.getByLabel("Doctor workbook").setInputFiles({name:"synthetic-browser.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:Buffer.from(await book.xlsx.writeBuffer())});
  await page.getByLabel("Data source").fill("Synthetic Playwright workbook");
  await page.getByLabel("Processing purpose").fill("Exercise import");
  await page.getByLabel(/I am authorized/).check();
  await page.getByRole("button",{name:"Upload and map columns"}).click();
  await expect(page.getByRole("heading",{name:"Map workbook columns"})).toBeVisible();
  await page.getByRole("button",{name:"Validate records"}).click();
  await expect(page.getByText(/the council and registration number already appear/i)).toBeVisible();
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"Confirm import"}).click();
  await expect(page.getByText("Completed",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Doctor directory",exact:true}).click();
  await expect(page.getByRole("link",{name:"Dr. Browser Test Alpha"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Dr. Browser Test Beta"})).toHaveCount(0);
  await page.getByLabel("Specialization").selectOption({label:"Cardiology"});
  await page.getByRole("button",{name:"Filter"}).click();
  await expect(page.getByText("1 doctor",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Dr. Browser Test Alpha"}).click();
  await expect(page.getByText("00001",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Sign out"}).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("draft branches and jobs stay private until admin publication",async({page})=>{
  await page.goto("/login");
  await page.getByLabel("Email address").fill("qa@example.test");
  await page.getByLabel("Password").fill(process.env.MEDFOLIO_BROWSER_PASSWORD!);
  await page.getByRole("button",{name:"Sign in"}).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.getByRole("link",{name:"Hospitals",exact:true}).click();
  await page.getByLabel("Group name").fill("Synthetic Hospital Group");
  await page.getByRole("button",{name:"Add hospital group"}).click();
  await page.getByRole("combobox",{name:"Hospital group",exact:true}).selectOption({label:"Synthetic Hospital Group"});
  await page.getByLabel("Branch name").fill("Synthetic Patancheru Branch");
  await page.getByRole("combobox",{name:"District",exact:true}).selectOption({label:"Sangareddy"});
  await page.getByLabel("City or town").fill("Patancheru");
  await page.getByLabel("Locality").fill("Synthetic Locality");
  await page.getByLabel("Authorized source").fill("Synthetic Playwright fixture");
  await page.getByRole("button",{name:"Save branch draft"}).click();
  await expect(page.getByRole("cell",{name:"Synthetic Patancheru Branch"})).toBeVisible();
  await page.goto("/hospitals?q=Synthetic");
  await expect(page.getByRole("heading",{name:"No branches found"})).toBeVisible();
  await page.goto("/admin/hospitals");
  await page.getByLabel("Source reviewed").check();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Published",{exact:true})).toBeVisible();
  await page.goto("/hospitals?district=sangareddy&q=Synthetic+Locality");
  await expect(page.getByRole("link",{name:"Synthetic Patancheru Branch"})).toBeVisible();
  await page.goto("/admin/jobs");
  await page.getByLabel("Job title").fill("Synthetic Cardiology Consultant");
  await page.getByRole("combobox",{name:"Hospital branch",exact:true}).selectOption({label:"Synthetic Hospital Group · Synthetic Patancheru Branch"});
  await page.getByLabel("Specialization").selectOption({label:"Cardiology"});
  await page.getByLabel("Description").fill("Synthetic vacancy for end-to-end publication testing.");
  await page.getByLabel("Authorized source").fill("Synthetic Playwright fixture");
  await page.getByRole("button",{name:"Save job draft"}).click();
  await expect(page.getByText("Draft",{exact:true})).toBeVisible();
  await page.goto("/jobs?specialty=cardiology&district=sangareddy");
  await expect(page.getByRole("heading",{name:"No opportunities found"})).toBeVisible();
  await page.goto("/admin/jobs");
  await page.getByLabel("Approved by hospital").check();
  await page.getByRole("button",{name:"Publish",exact:true}).click();
  await expect(page.getByText("Published",{exact:true})).toBeVisible();
  await page.goto("/jobs?specialty=cardiology&district=sangareddy");
  await page.getByRole("link",{name:"Synthetic Cardiology Consultant"}).click();
  await expect(page.getByRole("heading",{name:"Synthetic Cardiology Consultant"})).toBeVisible();
});

test("approving self-enrollments moves students and doctors to private directories", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Admin sign-in" })).toBeVisible();
  await page.getByRole("link", { name: "Self-enroll" }).click();
  await expect(page.getByRole("heading", { name: "Create your career profile" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const year = new Date().getUTCFullYear();
  for (const [stage, name, email, mobile, graduationYear] of [
    ["student", "Sample Final-year Student", "student@example.test", "9000000012", year + 1],
    ["doctor", "Dr. Sample Practitioner", "doctor@example.test", "9000000013", year - 4],
  ] as const) {
    await page.goto("/enroll");
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Mobile number").fill(mobile);
    await page.getByLabel("Career stage").selectOption(stage);
    await page.getByLabel("Qualification").selectOption("MBBS");
    await page.getByLabel("Medical college or institution").fill("Synthetic Medical College");
    await page.getByLabel("Graduation year").fill(String(graduationYear));
    await page.getByLabel("Preferred district").selectOption("Sangareddy");
    await page.getByLabel("Specialty of interest").selectOption("General Medicine");
    await page.getByRole("checkbox", { name: /Medfolio may review/ }).check();
    await page.getByRole("button", { name: "Submit career profile" }).click();
    await expect(page.getByRole("heading", { name: "Thank you for enrolling" })).toBeVisible();
  }

  await page.goto("/admin/students");
  await expect(page).toHaveURL(/\/login$/);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Email address").fill("qa@example.test");
  await page.getByLabel("Password").fill(process.env.MEDFOLIO_BROWSER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Self-enrollments" }).click();
  await page.getByRole("button", { name: "Approve and move to Student directory" }).click();
  await expect(page.getByRole("heading", { name: "Sample Final-year Student" })).toHaveCount(0);
  await page.getByRole("button", { name: "Approve and move to Doctor directory" }).click();
  await expect(page.getByText("No pending self-enrollments.")).toBeVisible();

  await page.getByRole("link", { name: "Student directory" }).click();
  await expect(page.getByRole("heading", { name: "Sample Final-year Student" })).toBeVisible();
  await expect(page.getByText("student@example.test")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dr. Sample Practitioner" })).toHaveCount(0);
  await page.getByRole("link", { name: "Doctor directory", exact: true }).click();
  await page.getByRole("link", { name: "Dr. Sample Practitioner" }).click();
  await expect(page.getByText("doctor@example.test")).toBeVisible();
  await expect(page.getByText("Sangareddy")).toBeVisible();
  await expect(page.getByText(/Synthetic Medical College/)).toBeVisible();
});
