import { useCallback, useState } from "react";
import Icon from "../../components/Icon/Icon";
import { SEARCH_MAX, createSmartphone, getCatalogue } from "../../api/smartphones";
import PhoneDetailsForm from "./PhoneDetailsForm";
import PhoneEditor from "./PhoneEditor";
import { EmptyNote, LoadState, Pager, ReleaseDate, Section } from "./adminUi";
import { phoneName, useAdminData, verifiedText } from "./adminUtils";

const PAGE_SIZE = 20;

export default function PhonesTab({ isAdmin, notify, onChanged }) {
  const [draft, setDraft] = useState("");
  const [filters, setFilters] = useState({ q: "", unverified: false, page: 1 });
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding] = useState(false);

  const loadPhones = useCallback(async () => {
    const params = { q: filters.q, verified: filters.unverified ? "false" : "", sort: "name" };
    const result = await getCatalogue({ ...params, page: filters.page }, PAGE_SIZE, { fresh: true });

    // Past the end (e.g. after deleting the only phone on the last page): show the last page instead.
    const lastPage = Math.max(Math.ceil(result.total / PAGE_SIZE), 1);
    if (filters.page > lastPage) {
      return getCatalogue({ ...params, page: lastPage }, PAGE_SIZE, { fresh: true });
    }
    return result;
  }, [filters]);
  const { data, loading, reloading, error, reload } = useAdminData(loadPhones);

  function changed() {
    reload();
    onChanged();
  }

  async function handleCreate(values) {
    const phone = await createSmartphone(values);
    setAdding(false);
    notify(phone.existing ? "That phone is already in the catalogue; opened it instead." : `Added ${values.modelName}.`);
    changed();
    setSelectedId(phone.id);
  }

  if (selectedId) {
    return (
      <PhoneEditor
        phoneId={selectedId}
        isAdmin={isAdmin}
        notify={notify}
        onChanged={changed}
        onClose={() => setSelectedId(null)}
      />
    );
  }

  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;
  // The loader falls back to the last page, so the pager does too.
  const currentPage = Math.min(filters.page, Math.max(totalPages, 1));

  return (
    <>
      {adding && (
        <Section title="Add a phone">
          <PhoneDetailsForm submitLabel="Add phone" onSubmit={handleCreate} onCancel={() => setAdding(false)} />
        </Section>
      )}

      <Section
        title="Catalogue"
        count={data?.total}
        actions={!adding && (
          <button type="button" className="ui-btn ui-btn-small ui-btn-primary" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Add phone
          </button>
        )}
      >
        <form
          className="admin-search"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters((prev) => ({ ...prev, q: draft.trim(), page: 1 }));
          }}
        >
          <input
            className="ui-input"
            type="search"
            placeholder="Model, brand or model code…"
            aria-label="Search phones"
            maxLength={SEARCH_MAX}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" className="ui-btn"><Icon name="search" /> Search</button>
        </form>

        <label className="ui-check admin-filter">
          <input
            type="checkbox"
            checked={filters.unverified}
            onChange={(event) => setFilters((prev) => ({ ...prev, unverified: event.target.checked, page: 1 }))}
          />
          Only phones waiting for verification
        </label>

        <LoadState loading={loading} reloading={reloading} error={error} errorMessage="Could not load phones." />
        {data?.data.length === 0 && !reloading && <EmptyNote>No phones match.</EmptyNote>}

        <ul className={`admin-list ${reloading ? "admin-stale" : ""}`} aria-busy={reloading}>
          {data?.data.map((phone) => (
            <li key={phone.id} className="admin-list-item">
              <div className="admin-list-main admin-phone-row">
                {phone.imageThumbUrl || phone.imageUrl ? (
                  <img className="admin-phone-thumb" src={phone.imageThumbUrl || phone.imageUrl} alt="" loading="lazy" />
                ) : (
                  <span className="admin-phone-thumb" aria-hidden="true" />
                )}
                <div>
                  <span className="admin-list-title">{phoneName(phone)}</span>
                  <div className="admin-meta">
                    {phone.verified ? verifiedText(phone) : <span className="admin-warning">Not verified</span>}
                  </div>
                </div>
              </div>
              <div className="ui-actions admin-list-actions">
                <ReleaseDate value={phone.releaseDate} />
                <button type="button" className="ui-btn ui-btn-small" onClick={() => setSelectedId(phone.id)}><Icon name="edit" /> Edit</button>
              </div>
            </li>
          ))}
        </ul>

        <Pager
          page={currentPage}
          totalPages={totalPages}
          onChange={(page) => setFilters((prev) => ({ ...prev, page }))}
        />
      </Section>
    </>
  );
}
