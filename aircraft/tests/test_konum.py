import numpy as np
import pytest

from konum import Beacon, Harita, Olcum, konum_hesapla, mesafeleri_olc, ornek_harita


def tam_olcumler(konum, harita):
    p = np.asarray(konum, float)
    return [Olcum(b.id, float(np.linalg.norm(p - b.konum))) for b in harita.beaconlar]


@pytest.mark.parametrize("gercek", [[800, 900, 60], [100, 1800, 150], [1950, 50, 30], [1000, 1000, 400]])
def test_gurultusuz_olcumde_konum_tam_bulunur(gercek):
    harita = ornek_harita()
    s = konum_hesapla(tam_olcumler(gercek, harita), harita)
    assert s.basarili
    np.testing.assert_allclose(s.konum, gercek, atol=1e-3)


def test_yerin_altindaki_ayna_cozum_secilmez():
    harita = ornek_harita()
    gercek = [700, 600, 40]
    s = konum_hesapla(tam_olcumler(gercek, harita), harita, ilk_tahmin=[700, 600, -30])
    assert s.basarili and s.konum[2] > 0
    np.testing.assert_allclose(s.konum, gercek, atol=1e-3)


def test_gurultulu_olcumde_yatay_hata_kucuk():
    harita = ornek_harita()
    rng = np.random.default_rng(0)
    gercek = np.array([900, 1100, 80])
    hatalar = []
    for _ in range(200):
        s = konum_hesapla(mesafeleri_olc(gercek, harita, sigma=1.0, menzil=None, rng=rng), harita)
        hatalar.append(np.hypot(*(s.konum - gercek)[:2]))
    # Alanın ortasında HDOP ~0.7: yatay hata ölçüm gürültüsü seviyesinde kalmalı
    assert np.percentile(hatalar, 95) < 2.0


def test_az_beacon_varsa_basarisiz():
    harita = ornek_harita()
    olcumler = tam_olcumler([800, 900, 60], harita)[:3]
    s = konum_hesapla(olcumler, harita)
    assert not s.basarili and s.beacon_sayisi == 3


def test_barometre_ile_uc_beacon_yeter():
    harita = ornek_harita()
    gercek = [800, 900, 60]
    olcumler = [o for o in tam_olcumler(gercek, harita) if o.beacon_id in ("B04", "B05", "B07")]
    s = konum_hesapla(olcumler, harita, irtifa=60.0)
    assert s.basarili
    np.testing.assert_allclose(s.konum, gercek, atol=1e-2)


def test_menzil_disindaki_beacon_duyulmaz():
    harita = ornek_harita()
    olcumler = mesafeleri_olc([-900, 400, 60], harita, sigma=0.0, menzil=1500)
    assert {o.beacon_id for o in olcumler} == {"B01", "B04", "B06"}


def test_dogrusal_dizilimde_tekil_geometri():
    harita = Harita([Beacon(f"D{i}", 100.0 * i, 0.0, 5.0) for i in range(5)], (0, 500, 0, 500))
    s = konum_hesapla(tam_olcumler([200, 300, 50], harita), harita)
    # Beacon'lar tek doğru üzerinde: konum doğruya göre simetrik, belirsiz
    assert not s.basarili or s.hdop > 10


def test_harita_json_kaydet_yukle(tmp_path):
    harita = ornek_harita()
    yol = tmp_path / "harita.json"
    harita.kaydet(yol)
    yeni = Harita.yukle(yol)
    assert yeni.beaconlar == harita.beaconlar and tuple(yeni.alan) == harita.alan


def test_yerel_koordinat_enlem_boylama_cevrilir():
    from konum.donusum import ORIJIN_BOYLAM, ORIJIN_ENLEM, yerelden_wgs84
    assert yerelden_wgs84(0, 0, 0)[:2] == (ORIJIN_ENLEM, ORIJIN_BOYLAM)
    enlem, boylam, irtifa = yerelden_wgs84(999.64, 800.32, 119.94)  # Hafta 10 sunumundaki örnek
    assert round(enlem * 1e7) == 410154066
    assert round(boylam * 1e7) == 289902828
    assert abs(irtifa - 204.94) < 1e-9
    # 1 km kuzey ≈ 0,009°
    assert abs(yerelden_wgs84(0, 1000, 0)[0] - ORIJIN_ENLEM - 0.009) < 2e-4
