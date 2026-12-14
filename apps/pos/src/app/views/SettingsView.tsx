import { useEffect, useState } from "react";
import { usePosSettings, useUpdatePosSettings } from "@shopkid/api";

export function SettingsView({ shopId }: { shopId: string }) {
  const { data, isLoading } = usePosSettings(shopId);
  const updateSettings = useUpdatePosSettings();
  const [allowCashRefund, setAllowCashRefund] = useState(false);
  const [hideOutOfStockOnline, setHideOutOfStockOnline] = useState(false);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data) {
      setAllowCashRefund(data.allowCashRefund);
      setHideOutOfStockOnline(data.hideOutOfStockOnline);
      setTaxInclusive(data.taxInclusive);
    }
  }, [data]);

  const save = () => {
    setSaved(false);
    updateSettings.mutate(
      { shopId, allowCashRefund, hideOutOfStockOnline, taxInclusive },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <div className="settings-view">
      <section className="panel">
        <div className="panel-head">
          <h2>POS settings · {shopId.toUpperCase()}</h2>
        </div>
        {isLoading ? (
          <p className="muted pad">Loading settings…</p>
        ) : (
          <div className="settings-body">
            <label className="setting-row">
              <div>
                <p className="strong">Allow cash refunds on returns</p>
                <p className="muted tiny">
                  When off, returns can only be settled with a credit note or an
                  exchange.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowCashRefund}
                onChange={(e) => setAllowCashRefund(e.target.checked)}
              />
            </label>

            <label className="setting-row">
              <div>
                <p className="strong">Hide out-of-stock products online</p>
                <p className="muted tiny">
                  When on, products with no in-stock sizes are removed from the
                  public storefront and search.
                </p>
              </div>
              <input
                type="checkbox"
                checked={hideOutOfStockOnline}
                onChange={(e) => setHideOutOfStockOnline(e.target.checked)}
              />
            </label>

            <label className="setting-row">
              <div>
                <p className="strong">Tax inclusive of MRP</p>
                <p className="muted tiny">
                  When on (default), the MRP already includes tax and the tax
                  component is derived from each product's tax rate. Turn off to
                  add tax on top of the price (tax-exclusive).
                </p>
              </div>
              <input
                type="checkbox"
                checked={taxInclusive}
                onChange={(e) => setTaxInclusive(e.target.checked)}
              />
            </label>

            {updateSettings.isError && (
              <p className="notice error">
                {(updateSettings.error as Error).message}
              </p>
            )}
            {saved && <p className="notice success">Settings saved.</p>}

            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={save}
                disabled={updateSettings.isPending}
              >
                {updateSettings.isPending ? "Saving…" : "Save settings"}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
