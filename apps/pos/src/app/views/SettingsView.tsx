import { useEffect, useState } from "react";
import {
  resolveMediaUrl,
  usePosSettings,
  useShops,
  useUpdatePosSettings,
  useUpdateShop,
  useUploadMedia,
} from "@shopkid/api";
import { UserManagementPanel } from "./UserManagementPanel";

export function SettingsView({ shopId }: { shopId: string }) {
  const { data, isLoading } = usePosSettings(shopId);
  const updateSettings = useUpdatePosSettings();
  const { data: shops } = useShops();
  const shop = shops?.find((item) => item.id === shopId);
  const updateShop = useUpdateShop();
  const uploadMedia = useUploadMedia();

  const [allowCashRefund, setAllowCashRefund] = useState(false);
  const [hideOutOfStockOnline, setHideOutOfStockOnline] = useState(false);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [returnPolicyMessage, setReturnPolicyMessage] = useState("");
  const [exchangeDays, setExchangeDays] = useState(0);
  const [saved, setSaved] = useState(false);

  const [shopName, setShopName] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [shopGstin, setShopGstin] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    if (data) {
      setAllowCashRefund(data.allowCashRefund);
      setHideOutOfStockOnline(data.hideOutOfStockOnline);
      setTaxInclusive(data.taxInclusive);
      setReturnPolicyMessage(data.returnPolicyMessage ?? "");
      setExchangeDays(data.exchangeDays ?? 0);
    }
  }, [data]);

  useEffect(() => {
    if (!shop) return;
    setShopName(shop.name);
    setShopAddress(shop.address ?? "");
    setShopGstin(shop.gstin ?? "");
    setLogoUrl(shop.logoUrl ?? null);
  }, [shop]);

  const save = () => {
    setSaved(false);
    updateSettings.mutate(
      {
        shopId,
        allowCashRefund,
        hideOutOfStockOnline,
        taxInclusive,
        returnPolicyMessage,
        exchangeDays,
      },
      { onSuccess: () => setSaved(true) },
    );
  };

  const handleLogoUpload = async (file: File | null) => {
    if (!file) return;
    setProfileError("");
    try {
      const asset = await uploadMedia.mutateAsync({
        shopId,
        file,
        alt: `${shopName || "Shop"} logo`,
      });
      setLogoUrl(asset.url);
    } catch (error) {
      setProfileError((error as Error).message);
    }
  };

  const saveProfile = () => {
    setProfileSaved(false);
    setProfileError("");
    const trimmedName = shopName.trim();
    if (!trimmedName) {
      setProfileError("Shop name is required");
      return;
    }
    updateShop.mutate(
      {
        shopId,
        input: {
          name: trimmedName,
          address: shopAddress,
          gstin: shopGstin,
          logoUrl,
        },
      },
      { onSuccess: () => setProfileSaved(true) },
    );
  };

  const logoPreview = resolveMediaUrl(logoUrl);

  return (
    <div className="settings-view">
      <section className="panel">
        <div className="panel-head">
          <h2>Shop profile</h2>
          <span className="muted tiny">
            Shown on invoices and when sharing them as PDF
          </span>
        </div>
        <div className="settings-body">
          <div className="modal-grid">
            <label>
              <span>Shop name</span>
              <input
                type="text"
                value={shopName}
                maxLength={160}
                placeholder="e.g. Little Bloom Boutique"
                onChange={(event) => setShopName(event.target.value)}
              />
            </label>
            <label>
              <span>GSTIN (tax details)</span>
              <input
                type="text"
                value={shopGstin}
                maxLength={20}
                placeholder="e.g. 27ABCDE1234F1Z5"
                onChange={(event) =>
                  setShopGstin(event.target.value.toUpperCase())
                }
              />
            </label>
            <label className="full">
              <span>Address</span>
              <textarea
                rows={2}
                value={shopAddress}
                maxLength={500}
                placeholder="Street, area, city, state, pincode"
                onChange={(event) => setShopAddress(event.target.value)}
              />
            </label>
          </div>

          <div className="logo-upload">
            <div className="logo-preview">
              {logoPreview ? (
                <img src={logoPreview} alt={`${shopName || "Shop"} logo`} />
              ) : (
                <span className="muted tiny">No logo</span>
              )}
            </div>
            <div className="logo-actions">
              <label className="btn tiny">
                {uploadMedia.isPending ? "Uploading…" : "Upload logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  disabled={uploadMedia.isPending}
                  onChange={(event) => {
                    void handleLogoUpload(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>
              {logoUrl && (
                <button
                  className="btn tiny ghost"
                  type="button"
                  onClick={() => setLogoUrl(null)}
                >
                  Remove logo
                </button>
              )}
              <span className="muted tiny">
                PNG, JPG, WebP or GIF up to 5 MB.
              </span>
            </div>
          </div>

          {(profileError || updateShop.isError) && (
            <p className="notice error">
              {profileError || (updateShop.error as Error).message}
            </p>
          )}
          {profileSaved && <p className="notice success">Shop profile saved.</p>}

          <div className="row-actions">
            <button
              className="btn primary"
              type="button"
              onClick={saveProfile}
              disabled={updateShop.isPending || uploadMedia.isPending}
            >
              {updateShop.isPending ? "Saving…" : "Save shop profile"}
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>POS settings · {shopId.toUpperCase()}</h2>
        </div>
        {isLoading ? (
          <p className="muted pad">Loading settings…</p>
        ) : (
          <div className="settings-body">
            <div className="modal-grid">
              <label className="full">
                <span>Return / exchange policy message</span>
                <textarea
                  rows={2}
                  value={returnPolicyMessage}
                  maxLength={500}
                  placeholder="e.g. Exchanges allowed within 7 days with original bill and tags intact."
                  onChange={(event) => setReturnPolicyMessage(event.target.value)}
                />
              </label>
              <label>
                <span>Exchange available within (days)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={exchangeDays}
                  onChange={(event) =>
                    setExchangeDays(
                      Math.min(365, Math.max(0, Number(event.target.value) || 0)),
                    )
                  }
                />
              </label>
            </div>
            <p className="muted tiny">
              Printed on the invoice PDF under "Return & Exchange Policy".
            </p>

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

      <UserManagementPanel shopId={shopId} />
    </div>
  );
}
