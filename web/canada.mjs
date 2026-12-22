// All source links are available without JavaScript.
const picker = document.querySelector('#paper-year');
const scans = document.querySelectorAll('#canada [data-year]');
function selectYear() {
  for (const scan of scans) {
    scan.hidden = picker.value !== 'all' && scan.dataset.year !== picker.value;
  }
}
picker.addEventListener('change', selectYear);
selectYear();
document.querySelector('#paper-picker').hidden = false;
