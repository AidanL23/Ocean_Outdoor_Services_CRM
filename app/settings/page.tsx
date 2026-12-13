import { PageHeader } from "@/components/ui/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import {
  getCompanySettings,
  getContactThresholds,
  getContractWording,
  getExtraServices,
  getServiceTasks,
  getServiceTypes,
} from "@/lib/settings";
import {
  AccentColourForm,
  CompanyProfileForm,
  ContractWordingForm,
  DocumentSettingsForm,
  LogoForm,
  WordingSettingsForm,
} from "./company-forms";
import { ThresholdsForm } from "./thresholds-form";
import { ExtraServicesList, ServiceTasksList, ServiceTypesList } from "./service-lists";
import { saveExtraService, saveServiceTask, saveServiceType } from "./actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [company, thresholds, serviceTypes, serviceTasks, extraServices, contractWording] = await Promise.all([
    getCompanySettings(),
    getContactThresholds(),
    getServiceTypes(),
    getServiceTasks(),
    getExtraServices(),
    getContractWording(),
  ]);

  return (
    <div>
      <PageHeader title="Settings" />
      <div className="space-y-4">
        <Card>
          <CardTitle>Company</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Shown in the side menu of every page and on estimates and invoices. The payment
            instructions are copied to each new estimate and invoice as its payment method line.
          </p>
          <CompanyProfileForm settings={company} />
        </Card>

        <Card>
          <CardTitle>Logo</CardTitle>
          <p className="mb-4 text-sm text-slate-600">PNG, JPEG or WebP, up to 2 MB.</p>
          <LogoForm logoPath={company.logo_path} />
        </Card>

        <Card>
          <CardTitle>Company colour</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Used for buttons, links and the current menu item, and on estimates, invoices and
            contracts. White text has to be readable on it, so a pale colour is refused. PDFs
            already saved keep the colour they were made with.
          </p>
          <AccentColourForm accent={company.accent_color} />
        </Card>

        <Card>
          <CardTitle>Documents and numbering</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            A new invoice starts with the default tax rate and is due this many days after its
            date. A new project gets the next P number, and its invoices share it (P1087, then
            P1087-2). An invoice with no project is a maintenance invoice and gets the next M
            number. The next numbers can&apos;t go back to a number already used.
          </p>
          <DocumentSettingsForm settings={company} />
        </Card>

        <Card>
          <CardTitle>Standard wording</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Copied to each new estimate or invoice, where it can be changed for that document.
            Changing it here doesn&apos;t change documents already made. The payment method line
            comes from the payment instructions above (write them to follow &quot;send the deposit
            by …&quot;, e.g. &quot;Zelle to you@example.com&quot;).
          </p>
          <WordingSettingsForm settings={company} />
        </Card>

        <Card>
          <CardTitle>Contract wording</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Copied to each new maintenance contract, where it can be changed for that contract.
            Changing it here doesn&apos;t change contracts already made. A line starting with
            &quot;- &quot; prints as a bullet. Put the owner&apos;s name in the contact block, e.g.
            &quot;Robert Van Pelt – Owner/Manager&quot;.
          </p>
          <ContractWordingForm wording={contractWording} />
        </Card>

        <Card>
          <CardTitle>Last contact colours</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Colours the Last contact column by days since the most recent activity note. These
            colours apply to leads and active clients. Declined and past clients are not coloured.
          </p>
          <ThresholdsForm initial={thresholds} />
        </Card>

        <Card>
          <CardTitle>Service types</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Offered on maintenance agreements. The season pre-fills a new agreement&apos;s dates
            (a season ending before it starts, like Oct–Jan, runs into the next year). Untick
            Active to stop offering a type; agreements that already use it keep its name.
          </p>
          <ServiceTypesList types={serviceTypes} saveAction={saveServiceType} />
        </Card>

        <Card>
          <CardTitle>Service tasks</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            The tasks an agreement can include (shown to whoever does the visit). Untick Active to
            stop offering a task; agreements that already include it keep it.
          </p>
          <ServiceTasksList tasks={serviceTasks} saveAction={saveServiceTask} />
        </Card>

        <Card>
          <CardTitle>Extras</CardTitle>
          <p className="mb-4 text-sm text-slate-600">
            Extra work added to an agreement without changing it (billed on top, on the month&apos;s
            invoice). The default price pre-fills when an extra is added and can be changed each time;
            leave it blank to type the price each time. Changing an entry doesn&apos;t change extras
            already logged. Untick Active to stop offering it.
          </p>
          <ExtraServicesList extras={extraServices} saveAction={saveExtraService} />
        </Card>
      </div>
    </div>
  );
}
