import styles from "./taiseel-home-loans-embed.module.css";

export function TaiseelHomeLoansEmbed() {
  return (
    <div className={styles.frame}>
      <iframe
        title="Taiseel Home Loans and BuyAbility"
        src="/taiseel-home-loans.html"
        loading="lazy"
        className={styles.iframe}
      />
    </div>
  );
}
