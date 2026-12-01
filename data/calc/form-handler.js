
// form handler functions ----------------------------
//formatCurrency
function formatCurrency(num) {	
	var currency = Number(num.replace(/[^0-9\.]+/g,""));
	if ( isNaN(parseFloat(currency)) )
		return 0.00;
	else
		return parseFloat(currency);
}

//isValidCurrency
function isValidCurrency (num) {
	var regex  = /^\$?[0-9]{1,3}(?:,?[0-9]{3})*(?:\.[0-9]{2})?$/;
	return regex.test(num);
}

//fullTrim
function fullTrim (str) {
	return str.replace(/^\s+|\s+$/g, '');
}

//numberWithCommas
function numberWithCommas(x) {
    var parts = x.toString().split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
}


//ccParseFloatFixed
function ccParseFloatFixed(x) {
	return ( parseFloat((''+x).replace(/,/g,'')) );
}



//clearAllForrmErrors
function clearAllForrmErrors() {
	clearFormError(formErrorType.missImportItem);
	clearFormError(formErrorType.missImportItemValue);

	var objSelInsurance = document.getElementById("calc-method");
	var selectedInsurance = objSelInsurance.options[objSelInsurance.selectedIndex].value;

	clearFormError(formErrorType.missCurrency);
	clearFormError(formErrorType.shipping);

	if (selectedInsurance != "Manual" || (selectedInsurance == "Manual" && isValidCurrency(document.getElementById("insurance").value))) {
		clearFormError(formErrorType.missInsuranceFee);
		clearFormError(formErrorType.generalHeading);
	}
}

function onChange_CalcMethod() {
	var objSelInsurance = document.getElementById("calc-method");
	var selectedInsurance = objSelInsurance.options[objSelInsurance.selectedIndex].value;
	
	
	if (selectedInsurance == "Manual") {
		document.getElementById("insurance").value = '0';
		document.getElementById("insurance").readOnly = false;
	}
	else
		document.getElementById("insurance").readOnly = true;
		
		
	onChange_subTotal1InputFields();
}

//setAllDynamicCurrencyLabels
function setAllDynamicCurrencyLabels (cur) {
	for (var i=1;i<3;i++) {
		document.getElementById("cur." + i).innerHTML = cur;
	}
}


//clearDynamicCalculations
function clearDynamicCalculations() {
	var objSelInsurance = document.getElementById("calc-method");
	var selectedInsurance = objSelInsurance.options[objSelInsurance.selectedIndex].value;
	if (selectedInsurance != "Manual")
		document.getElementById("insurance").value = '';
	setAllDynamicCurrencyLabels('');
	
}



// true to exit if manual selected
function onChange_subTotal1InputFields() {
	var isValid = true;
	var valueOfGood = document.getElementById("good-value").value;
	var objSelCurrency = document.getElementById("currency");
	var selectedCurrency = objSelCurrency.options[objSelCurrency.selectedIndex].value;
	var objSelInsurance = document.getElementById("calc-method");
	var selectedInsurance = objSelInsurance.options[objSelInsurance.selectedIndex].value;
	var shipping = document.getElementById("shipping").value;
	                                                                       // check shipping cost is blank and a number
	if ( (selectedCurrency == "-1") || (!isValidCurrency(valueOfGood)) || (fullTrim(shipping).length>0 && !isValidCurrency(shipping))  ) {
		clearDynamicCalculations();
		clearAllForrmErrors();
		return;
	}
	else {
		document.getElementById("sub.1").innerHTML = '' + numberWithCommas(parseFloat(formatCurrency(valueOfGood) + formatCurrency(shipping)).toFixed(2));
		if (selectedInsurance!="Manual")
			document.getElementById("insurance").value = parseFloat(formatCurrency(document.getElementById("sub.1").innerHTML) * 0.01).toFixed(2);
		document.getElementById("cur.1").innerHTML = selectedCurrency;
	}

}



function onClick_calculateCIF() {
	var isValid = true;
	var valueOfGood = document.getElementById("good-value").value;
	var shipping = document.getElementById("shipping").value;
	if (!isValidCurrency(valueOfGood)) 
	{
		document.getElementById("good-value").value = '';
	}else{
	  isValid=false;
	}
	
	
	
	if (fullTrim(shipping).length>0 && !isValidCurrency(shipping)) 
	{
		 document.getElementById("shipping").value = '';
	}else{
	  isValid=false;
	}
	
	if (!isValid){
		onChange_subTotal1InputFields();	
	}
	
	
		 
		
}

function reset_value1(){

document.getElementById("good-value").value = '';
document.getElementById("category").value = '';
document.getElementById("type").value = '';
document.getElementById("age").value = '';
document.getElementById("qty").value = '';
document.getElementById("currency").value = '';
document.getElementById("insurance").value = '';
document.getElementById("sub.1").value='';

}