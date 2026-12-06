import { Td } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { tracksLastContact } from "@/lib/clients/status";
import { describeLastContact, type ContactThresholds } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";

type Props = {
  lastContactAt: string | null;
  clientStatus: string | null;
  thresholds: ContactThresholds;
  now: Date;
};

function describe({ lastContactAt, clientStatus, thresholds, now }: Props) {
  return describeLastContact(lastContactAt, now, APP_TIME_ZONE, thresholds, {
    tracked: tracksLastContact(clientStatus),
  });
}

/** The coloured tag on the clients list. */
export function LastContactTag(props: Props) {
  const lc = describe(props);
  return (
    <span
      className={cn("inline-block whitespace-nowrap rounded-md px-2 py-0.5 font-semibold", lc.className)}
      title={lc.title}
    >
      {lc.text}
    </span>
  );
}

/** Table cell with the tag, for scanning the clients list. */
export function LastContactCell(props: Props) {
  return (
    <Td>
      <LastContactTag {...props} />
    </Td>
  );
}

/** Pill for the client page header. */
export function LastContactBadge(props: Props) {
  const lc = describe(props);
  return (
    <span
      className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", lc.className)}
      title={lc.title}
    >
      Last contact: {lc.text}
    </span>
  );
}
