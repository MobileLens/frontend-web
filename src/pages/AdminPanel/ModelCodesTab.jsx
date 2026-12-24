import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { getBuildModels, removeBuildModel } from "../../api/admin";
import Icon from "../../components/Icon/Icon";
import { loadPageOrLast, withoutRow } from "./adminPages";
import { DataTable, LoadState, Pager, Section } from "./adminUi";
import { errorText, formatDateTime, phoneName, useAdminData, useBusyIds } from "./adminUtils";

const PER_PAGE = 50;

async function loadCodes(page, limit) {
  const result = await getBuildModels(page, limit);
  return { ...result, data: result.data.map((row) => ({ ...row, id: row.key })) };
}

export default function ModelCodesTab({ notify }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => loadPageOrLast(loadCodes, page, PER_PAGE), [page]);
  const { data, loading, reloading, error, reload, setData } = useAdminData(load);
  const { isBusy, run } = useBusyIds();

  function remove(row) {
    if (!window.confirm(`Remove the code ${row.buildModel} from ${phoneName(row.phone)}? Devices with this code will no longer be matched to it.`)) return;

    run(row.key, async () => {
      try {
        await removeBuildModel(row.key);
        notify(`Removed ${row.buildModel}.`);
      } catch (err) {
        notify(errorText(err, "Could not remove the code."), "error");
        if (err.code !== "BUILD_MODEL_NOT_FOUND") return; // else someone removed it first
      }
      setData((prev) => withoutRow(prev, row.id));
      reload();
    });
  }

  return (
    <Section title="Recently added" count={data?.total}>
      <p className="admin-hint admin-section-intro">
        Any signed-in user can add their device&apos;s code to a phone, and every device with that code is then matched to it.
        Remove a code that is on the wrong phone.
      </p>

      <LoadState loading={loading} reloading={reloading} error={error} errorMessage="Could not load the model codes." />
      {data && (
        <DataTable
          rows={data.data}
          emptyMessage="No model codes yet."
          columns={[
            { key: "buildModel", label: "Code" },
            {
              key: "phone",
              label: "Phone",
              render: (row) => (row.phone
                ? <Link className="text-link" to={`/phone/${row.phone.id}`}>{phoneName(row.phone)}</Link>
                : "—"),
            },
            { key: "addedBy", label: "Added by", render: (row) => row.addedBy?.name ?? "Unknown" },
            { key: "createdAt", label: "Added", render: (row) => formatDateTime(row.createdAt) },
            {
              key: "actions",
              label: "",
              render: (row) => (
                <button
                  type="button"
                  className="ui-btn ui-btn-small ui-btn-danger"
                  aria-label={`Remove ${row.buildModel}`}
                  disabled={isBusy(row.key)}
                  onClick={() => remove(row)}
                >
                  <Icon name="trash" /> Remove
                </button>
              ),
            },
          ]}
        />
      )}

      {data && <Pager page={data.page} totalPages={Math.ceil(data.total / PER_PAGE)} onChange={setPage} />}
    </Section>
  );
}
