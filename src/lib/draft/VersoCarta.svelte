<!-- As costas da carta: vermelho dos Eagles, a cabeça da águia e um fio de moldura. -->
<span class="verso" aria-hidden="true">
	<img src="/arte/aguia-marca-dagua.svg" alt="" width="742" height="779" draggable="false" />
</span>

<style>
	.verso {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: inherit;
		background:
			radial-gradient(circle at 50% 42%, rgb(255 255 255 / 0.16), transparent 58%),
			repeating-linear-gradient(45deg, rgb(255 255 255 / 0.05) 0 1px, transparent 1px 9px),
			repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.05) 0 1px, transparent 1px 9px),
			linear-gradient(160deg, #c8202f, #a91825 45%, #580f20);
		box-shadow: inset 0 0 0 1px rgb(255 214 218 / 0.35);
	}

	.verso::after {
		content: '';
		position: absolute;
		inset: 5.5%;
		border: 1px solid rgb(255 236 238 / 0.42);
		border-radius: 6% / 4.4%;
	}

	img {
		width: 58%;
		height: auto;
	}
</style>
